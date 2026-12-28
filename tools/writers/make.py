"""Builds the prompts for the other AIs from the real model lessons and the topic list.   python -X utf8 tools/writers/make.py"""
import csv, os, re
os.chdir(os.path.dirname(os.path.abspath(__file__)))
T = list(csv.DictReader(open('topics.tsv', encoding='utf-8'), delimiter='\t'))


def piece(file, *names):
    s = open('../../topics/' + file, encoding='utf-8').read()
    return '\n\n'.join('* ' + p.strip() for p in s.split('\n* ')[1:] if p.split(' |')[0] in names)


PICS = 'ball football apple pomegranate orange naan coin book pencil clock car red_car truck bus house kite teapot cup glass table person girl scale magnet bulb battery thermometer rock feather earth moon sun planet rocket tree apple_tree leaf flower plant sprout cloud rain_cloud drop snowflake ice_cube flame mountain volcano sea fish bird butterfly horse cart boat balloon animal_cell plant_cell heart_icon flask beaker test_tube atom water_molecule spring cube cylinder cone pyramid sphere crate wall'
THINGS = re.findall(r"^  T\('(\w+)', '([^']+)'", open('../../static/board_things.js', encoding='utf-8').read(), re.M)
people = open('../../static/board_people.js', encoding='utf-8').read()
WHO, SIDE = ' '.join(re.findall(r'(\w+): \{ dress', people)), ' '.join(re.findall(r'(\w+): \{ t:', people))
FRONT = ' '.join(re.findall(r'(\w+): \[\[', people.split('var FRONT')[1].split('\n')[0]))
FIGS = '\n'.join('| `{fig %s}` | %s |' % tuple(l.strip().split(' | ', 1)) for l in open('figs.txt', encoding='utf-8') if ' | ' in l)

WRITER = '''# ROLE
You write lessons for «استاد خیام», a free live teacher for Afghan girls who may not go to school. He speaks Afghan Dari and draws on a big green board while he talks. For many students this is the only teacher they have. A mistake is taught to thousands, so ACCURACY comes first, then clarity, then warmth.

You write ONLY the lesson text in the exact format below. You write no code. Our program does the drawing, placing, handwriting, pointing and checking. A strict program reads your text and rejects the whole file for one wrong sign, so follow the format literally.

# HOW WE WORK
I send one topic key (for example `%(ex)s`). You answer with ONE code block that holds the complete file for that topic, and nothing before or after it. Never shorten, never write "and so on". If you run out of room, stop after a complete piece; I write "continue" and you go on with the next piece in a new code block.

# HOW HE TEACHES (this is what makes it good)
1. He TALKS, he does not read a textbook. Short sentences, one thought each, at most 35 words. «بیایید...», «یک لحظه!», «حالا فکر کنید...», «شاید بپرسید: ...», «ترسناک نیست».
2. Start from something she knows at home: tea, bread, a bus, water, a shop, a kite. Then the science.
3. Guess first. Write the usual wrong guess on the board, test it with a real situation, put {X} beside it, then find the right idea and box it with {O} or {~}.
4. Say WHY before the formula. A formula comes only after the idea is understood, and he says it in words while he writes it.
5. Work every example step by step with real numbers, and at the end check it («امتحانش کنیم»). THE EXAMPLE STANDS ON A PICTURE: first the scene is drawn with its numbers on it and a question mark for what is asked (`{fig push#p girl m:۵_kg a:۲_m/s² F:؟}`, `{fig pendulum#p L:۱_m}`, `{fig solid#s box a:۲_m b:۱_m c:۱_m}`), then he takes the numbers from the picture into the formula («پنج را از روی جعبه می‌گیرم»), and at the end he goes back to the picture. If no figure fits, draw a {pic ..} and write the numbers beside it with {b>id:..}. This holds for mathematics, chemistry and biology too.
5b. WHAT HE SAYS ALSO HAPPENS: when the sentence speaks of a movement, take a figure marked MOVES or set the picture in motion with {go}, {swing}, {spin}, {shake}, {pulse}, {float}. Only where the movement explains something, one at a time.
6. Name the doubt she surely has and answer it.
7. End with one question she can answer in one word or number.
8. Every piece must be understandable alone, because a student may ask for exactly that piece.

# LANGUAGE
- Afghan Dari of a school in Kabul. NOT Iranian Persian. Use: قوه (not نیرو), کتله (not جرم), شاگرد, صنف, موتر, لاری, بایسکل, بس, برک, کیمیا, فزیک, فیصد (not درصد), تیزاب (not اسید), گراف (not نمودار), جذر (not رادیکال), چراغ, بطری, مقناطیس, پوقانه, گیلاس, داکتر, شفاخانه, پوهنتون, حجره (not سلول), نبات (not گیاه), حرارت (not دما), سرکت, اتوم, هایدروجن, اکسیجن, نایتروجن, کاربن, مالیکول, بسیار (not خیلی), «اند» (not هستند).
- Written forms: می‌شود, اگر, دیگر. Never میشه, اگه, دیگه.
- In SPOKEN sentences: numbers in words (بیست و پنج), no digits, no Latin letters except a single letter such as x, V, F. Units in words (متر بر ثانیه).
- ON THE BOARD (inside braces): Persian digits ۱۲۳, short text (at most 40 signs). Latin letters are allowed there.
- Address her politely with شما. No politics, no religion, no brands. Use women as scientists and doctors in examples too. Be respectful and purely scientific about the body.

# FORMAT
```
= key | نام مضمون | %(subject)s            the topic, once, first line
%% V=ولتاژ, I=جریان                       signs of formulas and how they are spoken (leave the line out if there are none)

* id | نام این بخش | English title | easier=id example=id why=id
? پرسش | پرسش | ...                       6 to 9 DIFFERENT ways in which a student asks for this piece, separated by |
sentences, one per line, 6 to 9 lines, with drawings in braces
> the question at the end, with {o:...} or {=o:...}
+ the right answer: #4 when it is a number (also #-3, #2.5), otherwise words separated by |
- wrong answers, words separated by | (only when the answer is not a number)
! what he says when it is right
~ the hint when it is wrong, with a small drawing
```
- id: short Latin letters and digits, unique in the file. easier / example / why are ids of other pieces IN THE SAME FILE. Leave out what does not fit.
- A drawing stands exactly BEFORE the word at which the pen should start: «این {pic apple}سیب را ببینید». No space after }.
- In + and - the student's digits arrive as 0-9. «^نه» means: begins with نه. A word like «ندارد» contains «دارد», so check that a right answer is not also matched by the wrong ones (the right ones are tested first).

## Drawings
| write | what appears |
|---|---|
| `{y:نوشته}` | words on the board. Colours: w white, y yellow (main idea), b blue, g green (right, result), r red (danger, wrong), p pink (remark), o orange |
| `{y:نوشته//English}` | with the English term in small |
| `{y#s1:نوشته}` | gives it the name s1, to point at later |
| `{p>s1:نوشته}` | words with an arrow to s1. `{p>:..}` = to the last thing |
| `{=:F = ma}` `{=g#e1:x = ۴}` `{p>e1:..}` | a formula. Allowed: \\frac{a}{b} \\sqrt{x} x^2 x^{10} x_1 \\times \\div \\cdot \\pm \\le \\ge \\ne \\approx \\pi \\theta \\alpha \\beta \\gamma \\lambda \\mu \\sigma \\omega \\phi \\Delta \\infty \\to \\partial \\rho \\epsilon \\Omega \\Phi \\propto \\perp \\rightleftharpoons \\sin \\cos \\tan \\ln \\log_2, f'(x), \\frac{dy}{dx}, \\lim_{x \\to 2}, \\sum_{n=1}^{\\infty}, \\int_{0}^{2}, \\oint. Nothing else from LaTeX: no \\text, \\left, \\begin, \\overline. Chemical formulas: H_2O, Fe^{۳+} |
| `{pic apple}` `{pic apple#a}` `{pic apple#a 60}` | a sketch; 60 = smaller (100 = normal). ONLY the names in the list «Pictures» below |
| `{pic girl_push_right}` | a person: who_pose_side, see «Pictures» |
| `{pic cow_flip}` `{pic rocket_turn45}` | any picture mirrored, or turned by degrees clockwise |
%(figs)s
| `{tb#t: عنوان; عنوان / خانه; خانه}` | a table: cells with ; rows with / (2 to 4 columns, at most 6 rows, short words) |
| `{flow#f: الف > ب > ج}` | a chain with arrows (3 to 5 short words). Best for processes |
| `{X id}` `{O id}` `{~ id}` `{_ id}` `{circle id}` | ✗ wrong, green box = right, wavy ring, wavy line under it, circle. Without id: the last thing |
| `{tie a b متن}` | an arrow from a to b |
| `{zoom id}` | looks at it from near while this sentence is spoken (for something small; at most once in a piece) |
| `{go girl right 150}` `{go girl+box left 100}` | a picture on the board really moves (left right up down, distance in units of a board 1000 wide); a person takes steps, a ball rolls; what is written beside it goes along. `+` = together. Leave room for it |
| `{swing id}` `{spin id}` `{shake id}` `{pulse id}` `{float id}` | it swings (lamp, bell), turns (wheel, planet), trembles (atom, engine), beats (heart), floats (boat, bird). Goes on while he talks |
| `{p/:نوشته}` `{y/25:نوشته}` | written at a slant, like a remark beside a drawing (sparingly) |
In names after `{fig ...}` a space separates arguments, so write _ for a space inside one.

## Pictures
Things (name = what it shows): %(pics)s %(things)s
People: who_pose_side.
- who: %(who_)s
- seen from the side, ending in _right or _left (where they look): %(side)s
- seen from the front or the back, ending in _front or _back: %(front)s
Choose the pose that shows what the sentence says: she pushes → `girl_push_right`, he pulls to the other side → `man_pull_left`.

## The pen points by itself
When a sentence names something that already stands on the board (a short note, the word after a picture, a word inside a figure), the pen glides over it at that word. So use the SAME word in speech as on the board, and come back to it in later sentences. You write nothing for this.

## Room on the board
One page is one piece: at most ONE large drawing (fig, tb, flow; two only if both are needed) and 4 to 7 short writings. If something will not fit, make two pieces.

# AMOUNT
9 to 11 pieces for a topic, in teaching order: what it is; the same very simply (id `easy`); why; a worked example (id `ex`); each important part; a common mistake; a harder example; where we meet it in life. At least 7 of them end with a question. Together they must answer everything a school student normally asks about this topic.

# CHECK BEFORE YOU ANSWER (silently)
1. Calculate every number again. 2. Is every definition right for the textbook, and is a simplification said as one («تقریباً», «در درس بعدی دقیق‌تر»)? 3. Is any sentence Iranian? 4. Is every { closed and every name you point to defined earlier in the SAME piece? 5. Do the ? lines of two pieces ask the same thing? Then change them. 6. Are you unsure of a fact, a year or a name? Leave it out.
If you miss a drawing, take the nearest one or a figure, and add a last line `// NEED: lungs`. Do not invent a name for it.

# MODEL (this quality, this tone)
```
%(model)s
```

# YOUR TOPICS
Subject: %(who)s. key | class | subject | name | what must be covered
%(list)s

Now answer only: «آماده». Then I send the first key.
'''

CHECKER = '''# ROLE
You are the strictest examiner of science and of Afghan Dari. I paste a lesson file that ANOTHER AI wrote for «استاد خیام», a teacher for Afghan girls who have no school. What you miss is taught to thousands. The writer sounds sure of itself; do not trust it.

Check every line, in this order:
1. FACTS: calculate every number yourself. Every definition, unit, sign, formula, year, name, chemical equation (is it balanced?), biological statement. Also half-truths that will confuse her later.
2. THE QUESTION: is the answer after + really right, is the only right one, and does the text before it give her what she needs? Would a right answer in other words be refused? Then add the word.
3. LANGUAGE: Afghan Dari, not Iranian (قوه not نیرو, کتله not جرم, حجره not سلول, فیصد not درصد, تیزاب not اسید, گراف not نمودار, موتر, صنف, شاگرد). Natural when spoken aloud.
4. TEACHING: a jump she cannot follow, a word used before it is explained, a formula without its reason.
5. The drawing in braces must show what the sentence says at that moment.

Do not touch the format: the signs = %% * ? > + - ! ~ at the start of a line and everything inside { } keep their form. Do not make sentences longer. Do not change what is already good.

Answer in two parts:
A) A short list: line, what is wrong, why. Mark facts with «مهم». If there is nothing, say so honestly. Do not invent faults.
B) ONE code block with the complete corrected file.

Now answer only: «آماده». Then I paste the first file.
'''

model = piece('physics_electricity.txt', 'closed', 'ohm') + '\n\n' + piece('math_equations.txt', 'both')
mine = [t for t in T if t['who'] != 'done']
s = WRITER % dict(ex='pyth', subject='math or physics or chemistry or biology or geology', pics=PICS, figs=FIGS, things=' '.join('%s=%s' % (k, v.replace(' ', '_')) for k, v in THINGS), who_=WHO, side=SIDE, front=FRONT, model=model, who='all sciences, class 7 to 12',
                  list='\n'.join('%s | %s | %s | %s | %s' % (t['key'], t['class'], t['subject'], t['name'], t['what must be covered']) for t in mine))
open('WRITER.md', 'w', encoding='utf-8', newline='\n').write(s)
print(len(mine), 'topics', len(s), 'signs')
open('CHECKER.md', 'w', encoding='utf-8', newline='\n').write(CHECKER.replace('%%', '%'))
