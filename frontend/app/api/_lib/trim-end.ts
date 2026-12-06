/**
 * The text without the given characters at its end, in linear time.
 * Same result as text.replace(/[chars]+$/, "") (R02, Sonar S8786: that regex
 * backtracks on a long run of those characters followed by another one).
 * `chars` holds ASCII characters only, compared one UTF-16 code unit at a time.
 */
export function trimEndChars(text: string, chars: string): string {
  let end = text.length;
  while (end > 0 && chars.includes(text[end - 1])) end -= 1;
  return text.slice(0, end);
}
