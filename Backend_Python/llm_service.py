
import os
import json

from dotenv import load_dotenv
from google import genai

from report_models import ReportDraft

# Load environment variables
load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")

if not API_KEY:
    raise RuntimeError(
        "GEMINI_API_KEY is missing in backend/.env"
    )

# Create Gemini client
client = genai.Client(api_key=API_KEY)

def generate_report(scores, patient_id, scan_date):

    # Convert scores into readable JSON
    score_data = json.dumps(
        scores,
        indent=2
    )

    plain_language_guide = {
        "Cardiomegaly": "heart looks larger than expected",
        "Lung Opacity": "an area of the lung looks whiter; many causes are possible",
        "Effusion": "possible fluid around a lung",
        "Atelectasis": "part of the lung may not be fully inflated",
        "Consolidation": "an area of the lung looks denser; several causes are possible",
        "Lung Lesion": "an unusual-looking area in the lung that needs review",
        "Mass": "a larger area in the lung that needs review",
        "Nodule": "a small spot in the lung that needs review",
        "Fibrosis": "a pattern that can be seen with lung scarring",
        "Enlarged Cardiomediastinum": "the heart or central chest area looks wider than expected",
        "Pneumothorax": "possible air outside a lung",
        "Infiltration": "an area looks denser; this label does not explain why",
        "Emphysema": "a pattern that can be seen with damage to the lung air sacs",
        "Pleural_Thickening": "the lining around a lung may look thicker",
        "Fracture": "a possible break in a bone visible in the X-ray",
        "Edema": "a pattern that can be seen with extra fluid in the lungs",
        "Pneumonia": "a pattern that can be seen with lung infection, among other causes",
    }
    guide_data = json.dumps(plain_language_guide, indent=2)

    prompt = f"""
    You are formatting an educational AI research report.

    Project: MedVision AI
    Patient ID: {patient_id}
    Scan Date: {scan_date}

    X-ray scores produced by the computer model:
    {score_data}

    Plain-language descriptions for the model labels:
    {guide_data}

    Rules:
    1. Include one short bullet for every supplied model label, without omitting any, and show its exact X-ray score to four decimal places.
    2. Write for someone with no medical training, using short everyday words.
    3. Briefly explain medical terms the first time they appear.
    4. Say "the computer flagged" or "the model marked"; never say the patient has a condition.
    5. Do not diagnose a disease or infer severity or the patient's condition.
    6. Do not invent symptoms, history, image details, or observations.
    7. Call these "X-ray scores"; do not turn them into percentages, chances, or severity ratings.
    8. Explain that X-ray scores are not chances or diagnostic probabilities.
    9. The impression must say the system does not provide a diagnosis.
    10. Recommend that a qualified radiologist review the actual X-ray.
    11. Do not provide treatment recommendations.
    12. Keep the findings and impression brief and easy to understand.

    Generate a structured educational report draft.
    """

    response = client.models.generate_content(

        model="gemini-3.5-flash-lite",

        contents=prompt,

        config={
            "response_mime_type": "application/json",
            "response_schema": ReportDraft
        }
    )

    # Validate structured response
    report = ReportDraft.model_validate_json(
        response.text
    )

    return report.model_dump()
