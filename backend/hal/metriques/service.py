"""Metrics of a sector's reports (O14). No language model: SQL counts only.

Period: [depuis, jusqua). Default: the last 7 days, until now (Europe/Paris).
Seven days are counted on the Paris clock, so a week across a time change
still runs from the same hour to the same hour. The previous period has the
same length and ends where this one starts.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from hal.errors import ApiError
from hal.heures import in_range
from hal.metriques.keys import label, organe_key, plural
from hal.metriques.models import (
    BriefMetriques,
    Compte,
    MetriquesResponse,
    Periode,
    QuestionsMetriques,
    Recurrent,
    ResolutionMoyenne,
)
from hal.metriques.questions import QuestionLog, summarize
from hal.metriques.store import Bounds, Grouping, MetricsRepository
from hal.signaler.models import NOT_GIVEN

NO_PLACE = "lieu non précisé"
# A part named this many times at one place is said in the brief.
ALERT_MIN = 3
# Parts named in the brief line; the rest is « et N autres ».
LINE_PARTS = 3
# Key of the part « Non précisé » (T01) in par_organe.
NOT_GIVEN_KEY = organe_key(NOT_GIVEN)


def duration(minutes: float) -> str:
    """312 -> « 5 h 12 min » ; 45 -> « 45 min » ; 3000 -> « 2 j 2 h »."""

    total = max(0, round(minutes))
    days, rest = divmod(total, 1440)
    hours, mins = divmod(rest, 60)
    if days:
        return f"{days} j {hours} h" if hours else f"{days} j"
    if hours:
        return f"{hours} h {mins:02d} min" if mins else f"{hours} h"
    return f"{mins} min"


def still_open(ouverts: int) -> str:
    """« , 2 encore ouverts » ; « , 1 encore ouvert » ; "" when none (R02: was a nested conditional)."""

    if not ouverts:
        return ""
    plural = "s" if ouverts > 1 else ""
    return f", {ouverts} encore ouvert{plural}"


def _utc(moment: datetime) -> str:
    return moment.astimezone(UTC).replace(microsecond=0).isoformat()


class MetricsService:
    def __init__(
        self,
        *,
        repository: MetricsRepository,
        sector_ids: set[str],
        timezone: str,
        default_days: float = 7,
        recurring_min: int = 2,
        recurring_limit: int = 5,
        clock: Callable[[], datetime] | None = None,
        questions: QuestionLog | None = None,
    ) -> None:
        self._repository = repository
        self.questions = questions
        self._sector_ids = sector_ids
        self._timezone = timezone
        self._zone = ZoneInfo(timezone)
        self._default_days = default_days
        self._recurring_min = recurring_min
        self._recurring_limit = recurring_limit
        self._clock = clock or (lambda: datetime.now(UTC))

    # Inputs ------------------------------------------------------------------

    def now(self) -> datetime:
        return self._clock().astimezone(self._zone).replace(second=0, microsecond=0)

    def _check_sector(self, sector: str | None) -> str:
        value = (sector or "").strip()
        if value not in self._sector_ids:
            raise ApiError(400, "SECTEUR_INCONNU", f"Secteur inconnu : {value or '(vide)'}.")
        return value

    def _read(self, name: str, raw: str | None) -> datetime | None:
        if not raw or not raw.strip():
            return None
        try:
            moment = datetime.fromisoformat(raw.strip())
            # O29: outside 2000-2100, the conversion to Paris time overflowed (500).
            if not in_range(moment):
                raise ValueError(f"{name} hors de 2000-2100")
        except ValueError as exc:
            raise ApiError(
                400, "REQUETE_INVALIDE", f"{name} invalide : format ISO 8601 attendu (2026-12-05T07:00:00+01:00)."
            ) from exc
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=self._zone)
        return moment.astimezone(self._zone)

    def period(self, depuis: str | None, jusqua: str | None) -> tuple[datetime, datetime]:
        """[start, end) in Europe/Paris. Default: the 7 days before now."""

        end = self._read("jusqua", jusqua) or self.now()
        start = self._read("depuis", depuis)
        if start is None:
            # Wall-clock arithmetic on the Paris time, then back to a real instant.
            start = (end.replace(tzinfo=None) - timedelta(days=self._default_days)).replace(tzinfo=self._zone)
            start = start.astimezone(self._zone)
        if start >= end:
            raise ApiError(400, "REQUETE_INVALIDE", "depuis doit être avant jusqua.")
        return start, end

    def simulated_count(self) -> int:
        """Simulated history reports in the base, all sectors."""

        return self._repository.simulated()

    def record_question(
        self, *, texte: str, route: str, secteur: str | None, niveau: int | None, sait: bool
    ) -> str | None:
        """Keep a question asked now (O23). Returns its theme, or None without a log."""

        if self.questions is None:
            return None
        return self.questions.record(
            texte=texte, heure_utc=_utc(self._clock()), route=route, secteur=secteur, niveau=niveau, sait=sait
        )

    # Figures -----------------------------------------------------------------

    def _counts(self, bounds: Bounds, by: Grouping) -> list[Compte]:
        return [
            Compte(
                cle=row["cle"] or "",
                libelle=label(row["cle"] or "") or (NO_PLACE if by == "lieu" else "non précisé"),
                nombre=row["nombre"],
                ouverts=row["ouverts"],
                regles=row["regles"],
                precedent=row["precedent"],
                ecart=row["nombre"] - row["precedent"],
            )
            for row in self._repository.grouped(bounds, by)
        ]

    def _resolution(self, sector: str, start: str, end: str) -> ResolutionMoyenne:
        row = self._repository.resolution(sector, start, end)
        if not row["nombre"] or row["minutes"] is None:
            return ResolutionMoyenne(nombre=0, minutes=None, texte="aucun problème réglé")
        return ResolutionMoyenne(nombre=row["nombre"], minutes=round(row["minutes"]), texte=duration(row["minutes"]))

    def _recurring(self, bounds: Bounds) -> list[Recurrent]:
        rows = self._repository.recurring(
            bounds.secteur, bounds.debut, bounds.fin, minimum=self._recurring_min, limite=self._recurring_limit
        )
        items = []
        for row in rows:
            organe = label(row["organe_cle"] or "") or "Non précisé"
            lieu = label(row["lieu_cle"] or "") or NO_PLACE
            still = still_open(row["ouverts"])
            items.append(
                Recurrent(
                    organe=organe,
                    lieu=lieu,
                    nombre=row["nombre"],
                    ouverts=row["ouverts"],
                    materiels=row["materiels"],
                    dernier=datetime.fromisoformat(row["dernier_utc"]).astimezone(self._zone).isoformat(),
                    texte=f"{organe}, {lieu} : {row['nombre']} signalements{still}.",
                )
            )
        return items

    def _questions(
        self, sector: str, start_utc: datetime, end_utc: datetime, *, until_now: bool
    ) -> QuestionsMetriques | None:
        """Questions of [start, end) (O23). Default end (now, cut to the minute): the current minute counts."""

        if self.questions is None:
            return None
        if until_now:
            end_utc += timedelta(minutes=1)
        rows = self.questions.period(sector, _utc(start_utc), _utc(end_utc))
        return QuestionsMetriques.model_validate(summarize(rows))

    def metrics(self, sector: str | None, depuis: str | None = None, jusqua: str | None = None) -> MetriquesResponse:
        sector_id = self._check_sector(sector)
        start, end = self.period(depuis, jusqua)
        start_utc, end_utc = start.astimezone(UTC), end.astimezone(UTC)
        before_utc = start_utc - (end_utc - start_utc)  # same real length
        until_now = not (jusqua or "").strip()
        # T03: default end (now, cut to the minute): the current minute counts, as for the
        # questions. A report validated at 10h59 and read at 10h59 was missing from
        # « Cette semaine » while the brief showed it.
        count_end_utc = end_utc + timedelta(minutes=1) if until_now else end_utc
        bounds = Bounds(secteur=sector_id, avant=_utc(before_utc), debut=_utc(start_utc), fin=_utc(count_end_utc))

        totals = self._repository.totals(bounds)
        return MetriquesResponse(
            secteur=sector_id,
            depuis=start.isoformat(),
            jusqua=end.isoformat(),
            fuseau=self._timezone,
            total=totals["total"],
            ouverts=totals["ouverts"],
            regles=totals["regles"],
            simulees=totals["simulees"],
            ecart=totals["total"] - totals["precedent_total"],
            resolution_moyenne=self._resolution(sector_id, bounds.debut, bounds.fin),
            par_organe=self._counts(bounds, "organe"),
            par_materiel=self._counts(bounds, "materiel"),
            par_lieu=self._counts(bounds, "lieu"),
            recurrents=self._recurring(bounds),
            questions=self._questions(sector_id, start_utc, end_utc, until_now=until_now),
            precedente=Periode(
                depuis=before_utc.astimezone(self._zone).isoformat(),
                jusqua=start.isoformat(),
                total=totals["precedent_total"],
                ouverts=totals["precedent_ouverts"],
                regles=totals["precedent_regles"],
                resolution_moyenne=self._resolution(sector_id, bounds.avant, bounds.debut),
            ),
        )

    # The brief line ----------------------------------------------------------

    def brief_line(self, sector: str) -> BriefMetriques:
        """« Cette semaine sur ton secteur : 7 portes, 2 freins. » over the default period."""

        detail = self.metrics(sector)
        counted = [count for count in detail.par_organe if count.nombre > 0]
        # T03: a part never named (« Non précisé », T01) is not a part: it joins « autres ».
        parts = [count for count in counted if count.cle != NOT_GIVEN_KEY]
        unnamed = sum(count.nombre for count in counted if count.cle == NOT_GIVEN_KEY)
        if not counted:
            texte = "Cette semaine sur ton secteur : aucun signalement."
        else:
            named = [f"{count.nombre} {plural(count.libelle.lower(), count.nombre)}" for count in parts[:LINE_PARTS]]
            others = sum(count.nombre for count in parts[LINE_PARTS:]) + unnamed
            if others:
                named.append(f"{others} autre{'s' if others > 1 else ''}")
            texte = f"Cette semaine sur ton secteur : {', '.join(named)}."
        top = next((item for item in detail.recurrents if item.nombre >= ALERT_MIN and item.lieu != NO_PLACE), None)
        alerte = (
            f"Problème qui revient : {top.organe.lower()}, {top.lieu}, {top.nombre} fois en {self._default_days:g} jours."
            if top
            else None
        )
        return BriefMetriques(texte=texte, alerte=alerte, detail=detail)
