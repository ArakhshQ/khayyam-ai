"""Today's date for the assistant's prompts: the ordinary calendar and the solar Hijri one used in Afghanistan."""
from datetime import datetime, timedelta, timezone

KABUL = timezone(timedelta(hours=4, minutes=30))
MONTHS_AF = ['حمل', 'ثور', 'جوزا', 'سرطان', 'اسد', 'سنبله', 'میزان', 'عقرب', 'قوس', 'جدی', 'دلو', 'حوت']
MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
DAYS_FA = ['دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه', 'یکشنبه']


def solar(y, m, d):
    """Gregorian -> solar Hijri (year, month, day)."""
    g = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    y2 = y + 1 if m > 2 else y
    days = 355666 + 365 * y + (y2 + 3) // 4 - (y2 + 99) // 100 + (y2 + 399) // 400 + d + g[m - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    return (jy, 1 + days // 31, 1 + days % 31) if days < 186 else (jy, 7 + (days - 186) // 30, 1 + (days - 186) % 30)


def line(now=None, clock=False):
    n = (now or datetime.now(timezone.utc)).astimezone(KABUL)
    jy, jm, jd = solar(n.year, n.month, n.day)
    t = 'امروز (به وقت کابل): %s، %d %s %d هجری شمسی برابر با %d %s %d میلادی.' % (
        DAYS_FA[n.weekday()], jd, MONTHS_AF[jm - 1], jy, n.day, MONTHS_EN[n.month - 1], n.year)
    if clock:
        t += ' ساعت کابل اکنون %02d:%02d است (UTC %s).' % (n.hour, n.minute, n.astimezone(timezone.utc).strftime('%H:%M'))
    return t
