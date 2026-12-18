#!/usr/bin/env python3
"""Render the maintained Markdown report as a styled, paginated PDF."""
from __future__ import annotations

import html
import re
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
  HRFlowable,
  Paragraph,
  Preformatted,
  SimpleDocTemplate,
  Spacer,
  Table,
  TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "Report" / "Report.md"
OUTPUT = ROOT / "output" / "pdf" / "Cinemate_ML_Project_Report.pdf"
PAGE_WIDTH, PAGE_HEIGHT = A4
MARGIN = 0.68 * inch
ACCENT = colors.HexColor("#0D736F")
INK = colors.HexColor("#1F2937")
MUTED = colors.HexColor("#596579")
PALE = colors.HexColor("#EEF6F5")


def _register_fonts() -> tuple[str, str, str, str]:
  font_dir = Path("/System/Library/Fonts/Supplemental")
  regular = font_dir / "Arial Unicode.ttf"
  bold = font_dir / "Arial Bold.ttf"
  italic = font_dir / "Arial Italic.ttf"
  bold_italic = font_dir / "Arial Bold Italic.ttf"
  if all(path.is_file() for path in (regular, bold, italic, bold_italic)):
    pdfmetrics.registerFont(TTFont("ReportSans", str(regular)))
    pdfmetrics.registerFont(TTFont("ReportSans-Bold", str(bold)))
    pdfmetrics.registerFont(TTFont("ReportSans-Italic", str(italic)))
    pdfmetrics.registerFont(TTFont("ReportSans-BoldItalic", str(bold_italic)))
    pdfmetrics.registerFontFamily(
      "ReportSans",
      normal="ReportSans",
      bold="ReportSans-Bold",
      italic="ReportSans-Italic",
      boldItalic="ReportSans-BoldItalic",
    )
    return "ReportSans", "ReportSans-Bold", "ReportSans-Italic", "ReportSans-BoldItalic"
  return "Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"


REGULAR, BOLD, ITALIC, BOLD_ITALIC = _register_fonts()


def _inline(text: str) -> str:
  text = text.replace("\u2010", "-").replace("\u2011", "-")
  text = text.replace("\u2012", "-").replace("\u2013", "-")
  text = text.replace("\u2014", "--").replace("\u2212", "-")
  links: list[str] = []

  def save_link(match: re.Match[str]) -> str:
    label, url = match.group(1), match.group(2)
    links.append(
      f'<link href="{html.escape(url, quote=True)}" color="#0D736F">'
      f"{html.escape(label)}</link>"
    )
    return f"@@LINK{len(links) - 1}@@"

  text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", save_link, text)
  text = html.escape(text)
  text = re.sub(r"`([^`]+)`", r'<font name="Courier">\1</font>', text)
  text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
  text = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<i>\1</i>", text)
  for index, markup in enumerate(links):
    text = text.replace(f"@@LINK{index}@@", markup)
  return text.replace("\n", "<br/>")


def _make_styles() -> dict[str, ParagraphStyle]:
  base = getSampleStyleSheet()
  return {
    "title": ParagraphStyle(
      "ReportTitle", parent=base["Title"], fontName=BOLD, fontSize=26,
      leading=32, alignment=TA_LEFT, textColor=ACCENT, spaceAfter=8,
    ),
    "h2": ParagraphStyle(
      "Section", parent=base["Heading2"], fontName=BOLD, fontSize=16,
      leading=20, textColor=ACCENT, spaceBefore=15, spaceAfter=7, keepWithNext=True,
    ),
    "h3": ParagraphStyle(
      "Subsection", parent=base["Heading3"], fontName=BOLD, fontSize=12,
      leading=16, textColor=INK, spaceBefore=10, spaceAfter=5, keepWithNext=True,
    ),
    "body": ParagraphStyle(
      "Body", parent=base["BodyText"], fontName=REGULAR, fontSize=9.5,
      leading=14.2, textColor=INK, spaceAfter=7, alignment=TA_LEFT,
      allowWidows=0, allowOrphans=0,
    ),
    "bullet": ParagraphStyle(
      "BulletText", parent=base["BodyText"], fontName=REGULAR, fontSize=9.3,
      leading=13.7, textColor=INK, spaceAfter=1,
    ),
    "code": ParagraphStyle(
      "Code", parent=base["Code"], fontName="Courier", fontSize=8.5,
      leading=12, textColor=INK, backColor=PALE, borderPadding=7,
      spaceBefore=3, spaceAfter=8,
    ),
    "subtitle": ParagraphStyle(
      "Subtitle", parent=base["BodyText"], fontName=ITALIC, fontSize=10.5,
      leading=15, textColor=MUTED, spaceAfter=14,
    ),
  }


def _draw_page(canvas, doc) -> None:
  canvas.saveState()
  canvas.setStrokeColor(colors.HexColor("#D6E4E2"))
  canvas.setLineWidth(0.6)
  canvas.line(MARGIN, PAGE_HEIGHT - 0.45 * inch, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 0.45 * inch)
  canvas.setFont(REGULAR, 7.5)
  canvas.setFillColor(MUTED)
  canvas.drawString(MARGIN, PAGE_HEIGHT - 0.34 * inch, "CINEMATE  /  MACHINE LEARNING PROJECT")
  canvas.drawRightString(PAGE_WIDTH - MARGIN, 0.38 * inch, f"Page {doc.page}")
  canvas.line(MARGIN, 0.55 * inch, PAGE_WIDTH - MARGIN, 0.55 * inch)
  canvas.restoreState()


def _parse_markdown(markdown: str) -> list:
  styles = _make_styles()
  lines = markdown.splitlines()
  story = []
  index = 0
  title_seen = False
  in_code = False
  code_lines: list[str] = []

  while index < len(lines):
    line = lines[index]
    stripped = line.strip()
    if stripped.startswith("```"):
      if in_code:
        story.append(Preformatted("\n".join(code_lines), styles["code"]))
        code_lines = []
        in_code = False
      else:
        in_code = True
      index += 1
      continue
    if in_code:
      code_lines.append(
        line.replace("\u2010", "-").replace("\u2011", "-")
        .replace("\u2012", "-").replace("\u2013", "-")
        .replace("\u2014", "--").replace("\u2212", "-")
      )
      index += 1
      continue
    if not stripped:
      index += 1
      continue
    if stripped == "---":
      story.append(HRFlowable(width="100%", thickness=0.7, color=colors.HexColor("#D6E4E2"), spaceBefore=5, spaceAfter=8))
      index += 1
      continue
    heading = re.match(r"^(#{1,3})\s+(.+)$", stripped)
    if heading:
      level, text = len(heading.group(1)), _inline(heading.group(2))
      if level == 1:
        story.append(Paragraph(text, styles["title"]))
        if not title_seen:
          story.append(Paragraph("Current implementation, experimental results, and limitations", styles["subtitle"]))
          title_seen = True
      else:
        story.append(Paragraph(text, styles["h2"] if level == 2 else styles["h3"]))
      index += 1
      continue
    if stripped.startswith("|"):
      table_rows = []
      while index < len(lines) and lines[index].strip().startswith("|"):
        cells = [cell.strip() for cell in lines[index].strip().strip("|").split("|")]
        if not cells or all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells):
          index += 1
          continue
        table_rows.append([Paragraph(_inline(cell), styles["body"]) for cell in cells])
        index += 1
      if table_rows:
        col_count = max(map(len, table_rows))
        for row in table_rows:
          row.extend([Paragraph("", styles["body"])] * (col_count - len(row)))
        widths = [(PAGE_WIDTH - 2 * MARGIN) / col_count] * col_count
        table = Table(table_rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
        table.setStyle(TableStyle([
          ("BACKGROUND", (0, 0), (-1, 0), ACCENT),
          ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
          ("FONTNAME", (0, 0), (-1, 0), BOLD),
          ("VALIGN", (0, 0), (-1, -1), "TOP"),
          ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D6E4E2")),
          ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PALE]),
          ("LEFTPADDING", (0, 0), (-1, -1), 6),
          ("RIGHTPADDING", (0, 0), (-1, -1), 6),
          ("TOPPADDING", (0, 0), (-1, -1), 5),
          ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]))
        story.extend([table, Spacer(1, 8)])
      continue
    if stripped.startswith(("- ", "* ")) or re.match(r"^\d+\.\s", stripped):
      ordered = bool(re.match(r"^\d+\.\s", stripped))
      items: list[str] = []
      while index < len(lines):
        current = lines[index].strip()
        if not current:
          next_index = index + 1
          while next_index < len(lines) and not lines[next_index].strip():
            next_index += 1
          next_line = lines[next_index].strip() if next_index < len(lines) else ""
          next_match = re.match(r"^(?:[-*]\s+|\d+\.\s+)", next_line)
          if next_match:
            next_is_ordered = bool(re.match(r"^\d+\.\s", next_line))
            if next_is_ordered == ordered:
              index = next_index
              continue
          break
        match = re.match(r"^(?:[-*]\s+|\d+\.\s+)(.+)$", current)
        if not match or bool(re.match(r"^\d+\.\s", current)) != ordered:
          break
        items.append(_inline(match.group(1)))
        index += 1
      rows = []
      for item_number, item in enumerate(items, start=1):
        marker = f"{item_number}." if ordered else '<font color="#0D736F">•</font>'
        rows.append([
          Paragraph(marker, styles["bullet"]),
          Paragraph(item, styles["bullet"]),
        ])
      list_table = Table(
        rows,
        colWidths=[0.28 * inch, PAGE_WIDTH - 2 * MARGIN - 0.28 * inch],
        hAlign="LEFT",
        splitByRow=1,
      )
      list_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 1),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
      ]))
      story.extend([list_table, Spacer(1, 5)])
      continue

    paragraph_lines = [stripped]
    index += 1
    while index < len(lines):
      following = lines[index].strip()
      if (
        not following
        or following.startswith(("#", "|", "```", "---", "- ", "* "))
        or re.match(r"^\d+\.\s", following)
      ):
        break
      paragraph_lines.append(following)
      index += 1
    story.append(Paragraph(_inline(" ".join(paragraph_lines)), styles["body"]))

  if in_code and code_lines:
    story.append(Preformatted("\n".join(code_lines), styles["code"]))
  return story


def main() -> None:
  if not SOURCE.is_file():
    raise FileNotFoundError(f"Markdown source not found: {SOURCE}")
  OUTPUT.parent.mkdir(parents=True, exist_ok=True)
  document = SimpleDocTemplate(
    str(OUTPUT),
    pagesize=A4,
    rightMargin=MARGIN,
    leftMargin=MARGIN,
    topMargin=0.72 * inch,
    bottomMargin=0.78 * inch,
    title="Cinemate: Movie Recommendation System - Current Project Report",
    author="Cinemate ML Project",
    subject="Machine learning methods, evaluation, and limitations",
  )
  document.build(_parse_markdown(SOURCE.read_text(encoding="utf-8")), onFirstPage=_draw_page, onLaterPages=_draw_page)
  print(f"Created {OUTPUT}")


if __name__ == "__main__":
  main()
