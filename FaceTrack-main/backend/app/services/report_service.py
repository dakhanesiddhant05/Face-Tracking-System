import io
from datetime import date


def generate_excel(records) -> io.BytesIO:
    """Build and return an in-memory Excel workbook for the given attendance records."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = "Attendance Report"

    # ── Styles ────────────────────────────────────────────────────────────────
    header_font = Font(bold=True, color="FFFFFF", size=11)
    header_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
    thin = Side(style="thin")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    center = Alignment(horizontal="center", vertical="center")

    present_fill = PatternFill(start_color="D1FAE5", end_color="D1FAE5", fill_type="solid")
    absent_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")

    # ── Header row ────────────────────────────────────────────────────────────
    headers = [
        "#", "Date", "Time", "Student ID", "Name",
        "Class", "Section", "Session", "Status", "Confidence",
    ]
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center
        cell.border = border

    # ── Data rows ─────────────────────────────────────────────────────────────
    for row_idx, rec in enumerate(records, 2):
        is_present = rec.status.value == "present"
        row_data = [
            row_idx - 1,
            str(rec.date),
            str(rec.time) if rec.time else "",
            rec.student.student_id if rec.student else "",
            rec.student.name if rec.student else "",
            rec.class_name,
            rec.student.section if rec.student else "",
            rec.session or "",
            rec.status.value.upper(),
            f"{rec.confidence_score:.1f}%" if rec.confidence_score else "Manual",
        ]
        for col, value in enumerate(row_data, 1):
            cell = ws.cell(row=row_idx, column=col, value=value)
            cell.border = border
            cell.alignment = center
            if col == 9:  # Status column
                cell.fill = present_fill if is_present else absent_fill

    # ── Column widths ─────────────────────────────────────────────────────────
    widths = [5, 12, 10, 14, 24, 10, 10, 12, 12, 12]
    for col, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(col)].width = w

    ws.row_dimensions[1].height = 20
    ws.freeze_panes = "A2"

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output


def generate_pdf(records) -> io.BytesIO:
    """Build and return an in-memory PDF attendance report."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.platypus import (
        Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
    )

    output = io.BytesIO()
    doc = SimpleDocTemplate(
        output,
        pagesize=landscape(A4),
        leftMargin=1.5 * cm,
        rightMargin=1.5 * cm,
        topMargin=1.5 * cm,
        bottomMargin=1.5 * cm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Heading1"],
        fontSize=18,
        spaceAfter=6,
        textColor=colors.HexColor("#1E40AF"),
    )

    elements: list = []
    elements.append(Paragraph("FaceTrack — Attendance Report", title_style))
    elements.append(
        Paragraph(f"Generated on {date.today().strftime('%B %d, %Y')}", styles["Normal"])
    )
    elements.append(Spacer(1, 0.5 * cm))

    # ── Table ─────────────────────────────────────────────────────────────────
    col_headers = [
        "#", "Date", "Student ID", "Name", "Class", "Section", "Session", "Status", "Confidence",
    ]
    table_data = [col_headers]

    for idx, rec in enumerate(records, 1):
        table_data.append(
            [
                str(idx),
                str(rec.date),
                rec.student.student_id if rec.student else "",
                rec.student.name if rec.student else "",
                rec.class_name,
                rec.student.section if rec.student else "",
                rec.session or "",
                rec.status.value.upper(),
                f"{rec.confidence_score:.1f}%" if rec.confidence_score else "Manual",
            ]
        )

    col_widths = [
        0.8 * cm, 2.5 * cm, 2.5 * cm, 5 * cm,
        2 * cm, 2 * cm, 2.2 * cm, 2.5 * cm, 2.5 * cm,
    ]
    table = Table(table_data, colWidths=col_widths, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E40AF")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 9),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#F0F9FF"), colors.white]),
                ("FONTSIZE", (0, 1), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )

    elements.append(table)
    doc.build(elements)
    output.seek(0)
    return output
