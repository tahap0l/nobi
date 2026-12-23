#!/usr/bin/env python3
"""Writes the table of public holidays: src-tauri/src/agenda/calendars/holidays.txt.

    python3 scripts/holiday-table.py

The days come from the package `holidays` (MIT, github.com/vacanza/holidays), in the language of the country itself,
and only those that hold in all of it. A country begins with its code and its name; then a line for each holiday, its
days before a tab: "0101" is the first of January of every year, "260320" the 20 March of 2026 alone. Run it once a year
with the package brought up to date: days that follow the moon are settled late in some countries.
"""

import datetime
import pathlib
import re

import holidays

YEARS = range(2026, 2033)
# The countries behind Nobi's seventeen languages: what each calls itself, and the language of its days.
COUNTRIES = {
    "AR": ("Argentina", "es"), "AT": ("Österreich", "de"), "AU": ("Australia", "en_AU"), "AZ": ("Azərbaycan", "az"),
    "BE": ("België", "nl"), "BR": ("Brasil", "pt_BR"), "CA": ("Canada", "en_CA"), "CH": ("Schweiz", "de"),
    "CL": ("Chile", "es"), "CN": ("中国", "zh_CN"), "CO": ("Colombia", "es"), "DE": ("Deutschland", "de"),
    "ES": ("España", "es"), "FR": ("France", "fr"), "GB": ("United Kingdom", "en_GB"), "HK": ("香港", "zh_HK"),
    "ID": ("Indonesia", "id"), "IE": ("Ireland", None), "IN": ("India", "en_IN"), "IT": ("Italia", "it"),
    "JP": ("日本", "ja"), "KR": ("대한민국", "ko"), "KZ": ("Қазақстан", "kk"), "MX": ("México", "es"),
    "NL": ("Nederland", "nl"), "PE": ("Perú", "es"), "PL": ("Polska", "pl"), "PT": ("Portugal", "pt_PT"),
    "RU": ("Россия", "ru"), "SG": ("Singapore", None), "TR": ("Türkiye", "tr"), "TW": ("臺灣", "zh_TW"),
    "UA": ("Україна", "uk"), "US": ("United States", "en_US"), "VN": ("Việt Nam", "vi"),
}


def lines(code: str, language: str | None):
    days: dict[str, list[datetime.date]] = {}
    for day, names in sorted(holidays.country_holidays(code, years=YEARS, language=language).items()):
        # Two on one day are one entry there. A day off in exchange for another says which in its brackets, date and all:
        # that it is one will do.
        for name in names.split("; "):
            days.setdefault(re.sub(r"\s*[(（][^)）]*\d[^)）]*[)）]$", "", name), []).append(day)
    for name, dates in days.items():
        every_year = len(dates) == len(YEARS) and len({(d.month, d.day) for d in dates}) == 1
        yield f"{dates[0]:%m%d}" if every_year else " ".join(f"{d:%y%m%d}" for d in dates), name


table = []
for code, (name, language) in COUNTRIES.items():
    # Ukraine has none while martial law holds, says the package.
    if days := [f"{when}\t{holiday}" for when, holiday in lines(code, language)]:
        table += [f"{code} {name}", *days]
out = pathlib.Path(__file__).parent.parent / "src-tauri/src/agenda/calendars/holidays.txt"
out.write_text("\n".join(table) + "\n", encoding="utf-8")
print(f"{out}: {len(table)} lines, {out.stat().st_size // 1024} KiB")
