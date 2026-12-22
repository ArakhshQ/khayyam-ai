"""Reading the files a user sends in the chat: PDF, Word, Excel, CSV, PowerPoint, plain text.

extract() -> (text, problem). `problem` is a short code the caller turns into a sentence for the user:
  'unsupported' | 'broken' | 'locked' | 'empty' | 'scan' (a PDF of pictures: the caller may read it with pages()).
excerpt() -> the part of a long file worth sending for one question, so a follow-up about page 40 finds page 40.
Everything is bounded (characters, rows, unpacked size), so a crafted file cannot eat the server's memory.
"""
import csv
import io
import re
import zipfile

MAX_CHARS = 60000                     # what is kept of one file (saved with the conversation)
MAX_UNPACKED = 120 * 1024 * 1024      # docx / xlsx / pptx are zip files: refuse one that unpacks to more than this
TEXT_EXT = ('txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'srt', 'log', 'yml', 'yaml',
            'py', 'js', 'ts', 'css', 'java', 'c', 'cpp', 'h', 'cs', 'php', 'rb', 'go', 'sql', 'sh', 'kt', 'swift')
EXTENSIONS = ('pdf', 'docx', 'xlsx', 'xlsm', 'pptx') + TEXT_EXT
MARK = '[محتوای فایل'                 # every stored file starts with this mark (older chats have it too)


def ext_of(name):
    name = str(name or '').lower().strip()
    return name.rsplit('.', 1)[-1] if '.' in name else ''


def _decode(raw):
    for enc in ('utf-8-sig', 'utf-16' if raw[:2] in (b'\xff\xfe', b'\xfe\xff') else 'utf-8', 'cp1256'):
        try:
            return raw.decode(enc)
        except (UnicodeDecodeError, UnicodeError):
            continue
    return raw.decode('utf-8', errors='ignore')


def _zip_ok(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        return sum(i.file_size for i in z.infolist()) <= MAX_UNPACKED and len(z.infolist()) < 8000


class _Text:
    """Collects lines up to MAX_CHARS."""
    def __init__(self):
        self.parts, self.n, self.full = [], 0, False

    def add(self, line):
        if self.full:
            return False
        line = str(line)
        if self.n + len(line) > MAX_CHARS:
            line = line[:MAX_CHARS - self.n]
            self.full = True
        self.parts.append(line)
        self.n += len(line) + 1
        return not self.full

    def text(self):
        t = '\n'.join(self.parts).replace('\x00', '').strip()
        return t + ('\n[... ادامهٔ فایل به دلیل طولانی بودن خوانده نشد]' if self.full else '')


def _pdf(raw):
    import pymupdf
    doc = pymupdf.open(stream=raw, filetype='pdf')
    try:
        if doc.needs_pass:
            return '', 'locked'
        out, chars, total = _Text(), 0, doc.page_count
        for i, page in enumerate(doc):
            t = page.get_text().strip()
            chars += len(t)
            if t and not out.add(('— صفحهٔ %d —\n' % (i + 1) if total > 1 else '') + t):
                break
        if chars < 25 * min(total, 5):           # almost no letters: scanned pages
            return out.text(), 'scan'
        return out.text(), None
    finally:
        doc.close()


def _docx(raw):
    import docx
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    out = _Text()
    for block in docx.Document(io.BytesIO(raw)).iter_inner_content():       # paragraphs and tables in their real order
        if isinstance(block, Paragraph):
            if block.text.strip() and not out.add(block.text):
                break
        elif isinstance(block, Table):
            for row in block.rows[:400]:
                cells, last = [], None
                for c in row.cells:                                          # a merged cell comes several times
                    if c._tc is not last:
                        cells.append(' '.join(c.text.split()))
                    last = c._tc
                if not out.add(' | '.join(cells)):
                    break
    return out.text(), None


def _cell(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    if hasattr(v, 'isoformat'):
        return v.isoformat(sep=' ')[:16].replace(' 00:00', '') if hasattr(v, 'hour') and hasattr(v, 'year') else v.isoformat()
    return ' '.join(str(v).split())


def _xlsx(raw):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    out = _Text()
    try:
        for ws in wb.worksheets[:20]:
            if not hasattr(ws, 'iter_rows') or not out.add('## ورق: ' + str(ws.title)):
                continue
            blank = 0
            for row in ws.iter_rows(max_row=3000, max_col=40, values_only=True):
                cells = [_cell(v) for v in row]
                while cells and not cells[-1]:
                    cells.pop()
                if not cells:
                    blank += 1
                    if blank > 60:
                        break
                    continue
                blank = 0
                if not out.add(' | '.join(cells)):
                    break
    finally:
        wb.close()
    return out.text(), None


def _pptx(raw):
    from html import unescape
    out = _Text()
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names = sorted((n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)), key=lambda n: int(re.search(r'(\d+)\.xml', n).group(1)))
        for k, n in enumerate(names[:200], 1):
            xml = z.read(n).decode('utf-8', 'ignore')
            lines = [''.join(unescape(t) for t in re.findall(r'<a:t(?:\s[^>]*)?>([^<]*)</a:t>', p)) for p in re.findall(r'<a:p[ >].*?</a:p>', xml, re.S)]
            body = '\n'.join(l for l in lines if l.strip())
            if not out.add('— اسلاید %d —\n%s' % (k, body)):
                break
    return out.text() if names else '', None


def _csv(raw, ext):
    text = _decode(raw)
    try:
        delim = '\t' if ext == 'tsv' else csv.Sniffer().sniff(text[:4000], ',;\t|').delimiter
    except csv.Error:
        delim = ','
    out = _Text()
    for i, row in enumerate(csv.reader(io.StringIO(text), delimiter=delim)):
        if i > 5000 or not out.add(' | '.join(' '.join(c.split()) for c in row)):
            break
    return out.text(), None


def extract(raw, filename):
    ext = ext_of(filename)
    if ext not in EXTENSIONS:
        return '', 'unsupported'
    try:
        if ext in ('docx', 'xlsx', 'xlsm', 'pptx') and not _zip_ok(raw):
            return '', 'broken'
        if ext == 'pdf':
            text, why = _pdf(raw)
        elif ext == 'docx':
            text, why = _docx(raw)
        elif ext in ('xlsx', 'xlsm'):
            text, why = _xlsx(raw)
        elif ext == 'pptx':
            text, why = _pptx(raw)
        elif ext in ('csv', 'tsv'):
            text, why = _csv(raw, ext)
        else:
            out = _Text(); out.add(_decode(raw)); text, why = out.text(), None
    except Exception:
        return '', 'broken'
    return text, why or (None if text.strip() else 'empty')


def pages(raw, limit=6, max_side=1500):
    """The first pages of a scanned PDF as JPEG pictures."""
    import pymupdf
    out = []
    doc = pymupdf.open(stream=raw, filetype='pdf')
    try:
        for page in list(doc.pages(0, min(limit, doc.page_count))):
            k = min(3.0, max_side / max(page.rect.width, page.rect.height, 1))
            out.append(page.get_pixmap(matrix=pymupdf.Matrix(k, k), alpha=False).tobytes('jpeg', jpg_quality=80))
        return out, doc.page_count
    finally:
        doc.close()


# ---------------------------------------------------------------------------------------------------------------------------
_FA = str.maketrans('يكۀأإ۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', 'یکهاا01234567890123456789')
_STOP = {'این', 'است', 'برای', 'فایل', 'سند', 'چیست', 'کدام', 'کجا', 'بگو', 'کن', 'the', 'and', 'what', 'this', 'that', 'file', 'document',
         'for', 'from', 'with', 'در', 'به', 'از', 'که', 'را', 'با', 'چه', 'یک', 'های', 'صفحه'}


def _words(t):
    t = re.sub(r'[\u200c\u064b-\u065f]', ' ', str(t or '').translate(_FA).lower())
    return {w for w in re.findall(r'[\w]{2,}', t) if w not in _STOP}


def excerpt(text, question, cap):
    """At most `cap` characters of a file: all of it when it fits, else its beginning plus the parts that share words with the question."""
    if len(text) <= cap:
        return text
    size = 1200
    chunks, i = [], 0
    while i < len(text):
        j = min(len(text), i + size)
        if j < len(text):
            cut = max(text.rfind('\n', i + size // 2, j), text.rfind(' ', i + size // 2, j))
            j = cut if cut > i else j
        chunks.append(text[i:j]); i = j
    want = _words(question)
    low = str(question or '').translate(_FA)
    page = re.search(r'(?:صفح[هٔۀ]*|اسلاید|page|slide)\s*[:#]?\s*(\d{1,4})', low, re.I)
    keep, room = {0}, cap - len(chunks[0]) - 200
    score = {}
    for k, c in enumerate(chunks):
        s = len(want & _words(c)) if want else 0
        if page and re.search(r'— (?:صفحهٔ|اسلاید) %s —' % page.group(1), c):
            s += 50
            score[k + 1] = score.get(k + 1, 0) + 40          # the page may run on into the next piece
        score[k] = score.get(k, 0) + s
    order = sorted((k for k in range(1, len(chunks))), key=lambda k: (-score.get(k, 0), k))
    for k in order:
        if len(chunks[k]) > room:
            break
        keep.add(k); room -= len(chunks[k])
    out, prev = [], -1
    for k in sorted(keep):
        if k != prev + 1:
            out.append('[...]')
        out.append(chunks[k].strip('\n')); prev = k
    if prev != len(chunks) - 1:
        out.append('[...]')
    return '\n'.join(out) + '\n[این فایل طولانی است؛ بخش‌های مرتبط با پرسش آورده شده است]'


def split_stored(content):
    """A stored user message -> (what the user typed, file part or '')."""
    i = str(content or '').find('\n\n' + MARK)
    return (content, '') if i < 0 else (content[:i], content[i + 2:])
