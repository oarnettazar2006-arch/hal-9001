from hal.models import Answer, format_minute, media_url


def test_format_minute():
    assert format_minute(0) == "00:00"
    assert format_minute(5.9) == "00:05"
    assert format_minute(754) == "12:34"
    assert format_minute(3723) == "1:02:03"


def test_media_url_points_to_the_second():
    assert media_url("michel-portes.mp4", 754.8) == "/media/michel-portes.mp4#t=754"
    assert media_url("michel portes.mp4", 3) == "/media/michel%20portes.mp4#t=3"


def test_unknown_answer_matches_the_contract():
    assert Answer.unknown().model_dump(exclude={"calcul"}) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
