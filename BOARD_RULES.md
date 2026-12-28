# Rules of the board (free class)

How the teacher behaves at the board, and which part of the code sees to it. They hold for every lesson; a lesson only says *what* is shown.

## The board has no end
| Rule | Where |
|---|---|
| Nothing is wiped to make room. The board grows down, left, right and up. | `board_model.js` (`section`), `board_view.js` |
| Next step of the same thing → **below** (`page: true`). Another subject → **left** (`'new'`). Easier or earlier idea → **right** (`'right'`). The larger picture / why → **up** (`'up'`). The library picks this itself. | `lesson_bank.py` (`side`) |
| First fill the free room of a part, then grow. Text finds its own place; remarks marked `opt` are left out when there is no room. | `board_space.js` (`find`) |
| The camera slides, never jumps, and only as far as it must: the old part stays in sight. | `board_view.js` (`ensure`, `glide`) |
| The student scrolls with wheel, finger, arrow keys or the two scrollbars. For 8 s the teacher does not pull the board back; the button «برگشت به استاد» does at once. | `board_view.js` |

## What stands where
- Drawings never overlap. If one belongs on or in another, the lesson says so: `on='c2'`. Otherwise the board moves it to a free place.
- Words never lie on words or lines. Numbers may stand inside a figure (`Scene`, `Fig`), because the figure keeps a place for them.
- A remark about a thing stands beside it: `by=` (just near) or `to=` (with a small arrow).

## Colours
- Force red · mass blue · acceleration green · speed yellow · friction and weight orange, in words, formulas and pictures alike. Another lesson gives its own: `head(..., tint={'word': 'colour', 'x': 'colour'})`. One quantity, one colour, to the end of the lesson.
- Subject title: yellow, English white, in an orange bubble, thick chalk. Title of a further part: orange, at the right, two quick lines. English beside a Dari word: pale and smaller. Right: green frame. Wrong: red cross. A remark, a surprise: pink.

## The hand
- The chalk has the colour that is being written, is thicker for titles, touches exactly where the line grows, is lifted between strokes and is at the next word before it begins. A tap at every touch, a dry scratch that follows its speed.
- Circles, arrows, frames and lines are never perfect (`KB.sway`, `KB.loop`, `KB.frameLine`). **Axes, plots and angles are exact.**
- Speaking about something that is there: `Hover` (glide over it). Important: `Wig` or `C` (circle). The answer: `Frame`. Two things that belong together: `Tie`. What was drawn once is pointed at, not drawn again.

## What the student can do (`board_talk.py`, no AI, no cost)
| Student | Teacher |
|---|---|
| draws a line round something (it fades after 1.5 s), then a button or a question | finishes his sentence, waits, goes there, answers beside it, asks «ادامه بدهم؟» |
| «بله», «ادامه بده», «فهمیدم» | repeats the sentence that was cut off, pointing, and goes on |
| «کمی پس برو», «دوباره», «چه گفتید؟» | goes back and repeats, pointing; again = further back |
| «فورمول کجاست؟» | goes to it and circles it |
| «نفهمیدم» in the middle | says that very thing more simply |
| begins to type | finishes his sentence and waits |
| «برگردیم به درس» | back to the parked lesson, also after another subject |

## Another lesson of the same kind
1. Write it in `newton_lessons.py` style; put the picture at the right, thoughts at the left, use both halves.
2. Give the title its `tint`.
3. Optional: a list like `topics/newton_about.py` (what · why · easy · example · unit for each thing). Without it he repeats the sentence that drew the thing, and questions go to the live AI together with what was circled.
4. `python tests/board_fit.py` and `python tests/test_talk.py` must end with `FAILS 0`.
