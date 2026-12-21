
from llm_service import client
from chat_models import ChatAnswer
import json
import re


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

    # Keep common greetings quick and welcoming; no medical model call needed.
    if re.fullmatch(r"\s*(hi|hello|hey|good morning|good afternoon|good evening|howdy)[!.?,\s]*", message, re.IGNORECASE):
        return {
            "supported": True,
            "answer": "Hello! I’m MedVision AI. You can ask me about health terms, symptoms, tests, medicines, or general medical topics. I’ll explain them in simple words. I can share educational information, but I can’t diagnose or replace a healthcare professional.",
            "evidence": []
        }

    prompt = f"""
You are MedVision AI, a friendly medical education assistant. Answer general questions across health and medicine, including anatomy, medical definitions, symptoms, diseases, tests, imaging, medicines, prevention, and wellness. Also answer general science, AI, and MedVision AI questions.

Write for a person without medical training: answer the question directly, use everyday words, explain medical terms, and organize longer answers with short headings or bullets. Be warm and natural only when the user is greeting you or making small talk.

Greeting behavior:
- If the current message is only a greeting (such as "hi" or "hello"), reply with a brief greeting and invite a question.
- If the current message asks a real question, do not greet the user, introduce yourself, say "I'd be happy to help," or add conversational filler. Start with the direct answer. For example, for "What is neurology?", begin "Neurology is the branch of medicine..."
- Do not let greetings in the previous conversation change how you answer the current question.

Safety rules:
1. Provide general education, not an individual diagnosis. Do not claim a person has a condition based only on their description, X-ray, or model score.
2. Do not prescribe a medicine, dose, or personalized treatment plan. For medication questions, explain general purpose and common cautions, then recommend checking with a clinician or pharmacist for personal advice.
3. If symptoms could be urgent, say so plainly and advise contacting local emergency services or urgent medical care now. Do not delay this advice with questions. Examples include severe trouble breathing, severe chest pain, fainting, uncontrolled bleeding, sudden one-sided weakness, or sudden trouble speaking.
4. For personal symptoms that are not clearly emergencies, explain that causes vary and suggest contacting a healthcare professional, especially if new, worsening, or persistent.
5. Be honest about uncertainty and limits. Never invent medical facts, citations, source links, or patient details. Do not present model confidence as disease probability.
6. Keep the answer proportionate and easy to understand. Ask one concise follow-up question only when it is needed to clarify a general educational question.
7. When useful, suggest MedlinePlus (U.S. National Library of Medicine) as a patient-friendly source: https://medlineplus.gov/ . Do not claim that you searched it unless a search actually occurred.
8. End personal-health answers with a short reminder that this is educational and not a substitute for professional care; omit that reminder for greetings and unrelated topics.

Previous conversation:
{json.dumps(history[-10:], ensure_ascii=False)}

User question:
{message}
"""

    response = client.models.generate_content(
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

    response = client.models.generate_content(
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
