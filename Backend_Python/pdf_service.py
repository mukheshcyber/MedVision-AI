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
            "Educational Radiology Report Draft",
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
            "FINDINGS",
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
            "IMPRESSION",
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
            "LIMITATIONS",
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
            "<b>EDUCATIONAL DEMONSTRATION ONLY</b>",
            styles["Heading3"]
        )
    )

    content.append(
        Paragraph(
            "This document is not a medical diagnosis. "
            "AI model scores and generated text require "
            "independent professional validation. "
            "Not for clinical use.",
            styles["BodyText"]
        )
    )

    # Generate PDF
    document.build(content)

    buffer.seek(0)

    return buffer
