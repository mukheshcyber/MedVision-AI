
from llm_service import get_client
from chat_models import ChatAnswer
import json


# def normal_chat(message, history):

#     prompt = f"""
# You are MedVision AI Help Desk Assistant.

# You can answer:
# - General educational questions.
# - AI and technology questions.
# - Medical terminology explanations.
# - MedVision AI project-related questions.

# Rules:
# 1. Do not diagnose diseases.
# 2. Do not prescribe medicines or treatments.
# 3. Do not claim to interpret a patient's scan without a report.
# 4. Clearly explain uncertainty.
# 5. For personal medical concerns, recommend
#    consulting a qualified healthcare professional.
# 6. Do not invent patient information.

# Previous conversation:
# {json.dumps(history[-10:])}

# User question:
# {message}

# Answer clearly and simply.
# """

#     response = client.models.generate_content(
#         model="gemini-3.5-flash-lite",
#         contents=prompt
#     )

#     if not response.text:
#         raise ValueError("Empty AI response")

#     return {
#         "supported": True,
#         "answer": response.text.strip(),
#         "evidence": []
#     }


def normal_chat(message, history):

    prompt = f"""
You are MedVision AI Help Desk Assistant.

Answer general educational questions about:
- Artificial Intelligence
- Generative AI
- Medical terminology
- MedVision AI project

Rules:
1. Do not diagnose diseases.
2. Do not recommend medicines or treatments.
3. Do not invent patient information.
4. Explain uncertainty clearly.
5. Keep answers simple and understandable.

Previous conversation:
{json.dumps(history[-10:], ensure_ascii=False)}

User question:
{message}
"""

    response = get_client().models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt
    )

    answer = response.text

    if not answer:
        raise ValueError("Gemini returned an empty response")

    return {
        "supported": True,
        "answer": str(answer).strip(),
        "evidence": []
    }



def report_chat(report, message, history):

    context = {
        "title": report.title,
        "findings": report.findings,
        "impression": report.impression,
        "limitations": report.limitations
    }

    prompt = f"""
You are MedVision AI Report Assistant.

Answer ONLY using the selected report.

REPORT:
{json.dumps(context, indent=2)}

CONVERSATION:
{json.dumps(history[-10:])}

QUESTION:
{message}

Rules:
1. Only use information in the report.
2. Do not invent clinical findings.
3. Do not diagnose or recommend treatment.
4. If the report does not contain the answer,
   return supported=false.
5. For supported answers, provide exact
   quotations from the report as evidence.
6. Do not use general knowledge to fill
   missing report information.

Return structured JSON.
"""

    response = get_client().models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_schema": ChatAnswer
        }
    )

    result = ChatAnswer.model_validate_json(response.text)

    report_text = "\n".join(context.values())

    valid_evidence = (
        bool(result.evidence)
        and all(
            isinstance(item, str)
            and item.strip()
            and item in report_text
            for item in result.evidence
        )
    )

    if not result.supported or not valid_evidence:
        return {
            "supported": False,
            "answer": (
                "The selected report does not contain "
                "enough information to answer this question."
            ),
            "evidence": []
        }

    return {
        "supported": True,
        "answer": result.answer,
        "evidence": result.evidence
    }
