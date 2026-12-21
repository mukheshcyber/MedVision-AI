from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer
)


def create_pdf(report):

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=45,
        leftMargin=45,
        topMargin=45,
        bottomMargin=45
    )

    styles = getSampleStyleSheet()

    content = []

    # Main Title
    content.append(
        Paragraph(
            "MEDVISION AI",
            styles["Title"]
        )
    )

    content.append(
        Paragraph(
            "Educational X-ray Report",
            styles["Heading2"]
        )
    )

    content.append(Spacer(1, 0.3 * inch))

    # Patient Details
    content.append(
        Paragraph(
            "<b>Patient ID:</b> " +
            escape(report.patient_id),
            styles["Normal"]
        )
    )

    content.append(
        Paragraph(
            "<b>Patient Name:</b> " +
            escape(report.patient_name),
            styles["Normal"]
        )
    )

    content.append(
        Paragraph(
            "<b>Scan Date:</b> " +
            escape(report.scan_date),
            styles["Normal"]
        )
    )

    content.append(Spacer(1, 0.3 * inch))

    # Report Title
    content.append(
        Paragraph(
            escape(report.title),
            styles["Heading2"]
        )
    )

    # Findings Section
    content.append(
        Paragraph(
            "WHAT THE COMPUTER NOTICED",
            styles["Heading2"]
        )
    )

    content.append(
        Paragraph(
            escape(report.findings).replace(
                "\n", "<br/>"
            ),
            styles["BodyText"]
        )
    )

    content.append(Spacer(1, 0.2 * inch))

    # Impression Section
    content.append(
        Paragraph(
            "SHORT SUMMARY IN EVERYDAY LANGUAGE",
            styles["Heading2"]
        )
    )

    content.append(
        Paragraph(
            escape(report.impression).replace(
                "\n", "<br/>"
            ),
            styles["BodyText"]
        )
    )

    # Limitations Section
    content.append(Spacer(1, 0.2 * inch))

    content.append(
        Paragraph(
            "WHAT THIS REPORT CANNOT TELL YOU",
            styles["Heading2"]
        )
    )

    content.append(
        Paragraph(
            escape(report.limitations).replace(
                "\n", "<br/>"
            ),
            styles["BodyText"]
        )
    )

    content.append(Spacer(1, 0.3 * inch))

    # Reviewer Section
    content.append(
        Paragraph(
            "REVIEWER",
            styles["Heading2"]
        )
    )

    content.append(
        Paragraph(
            escape(report.reviewer_name),
            styles["Normal"]
        )
    )

    content.append(Spacer(1, 0.4 * inch))

    # Educational Disclaimer
    content.append(
        Paragraph(
            "<b>PLEASE READ</b>",
            styles["Heading3"]
        )
    )

    content.append(
        Paragraph(
            "This is a computer-generated educational report, not a diagnosis. "
            "The scores do not show the chance that a condition is present. "
            "A qualified radiologist must review the original X-ray.",
            styles["BodyText"]
        )
    )

    # Generate PDF
    document.build(content)

    buffer.seek(0)

    return buffer
