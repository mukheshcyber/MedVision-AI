
import { useState, useEffect } from "react";
import "./UI.css";
import ThermalXrayPreview from "./ThermalXrayPreview";
import ReferenceComparison from "./ReferenceComparison";
import ExplainabilityGallery from "./ExplainabilityGallery";

const API = "http://127.0.0.1:8000";

const plainLanguageFinding = {
  "No Finding": "The model did not flag a listed finding; this does not guarantee the X-ray is normal.",
  "Support Devices": "A tube or other medical device may be visible in the image.",
  "Pleural Effusion": "The model flagged possible fluid around a lung.",
  Atelectasis: "Part of the lung may not be fully inflated.",
  Consolidation: "An area of the lung looks denser than usual; there can be several causes.",
  Infiltration: "An area looks denser than expected, but this label does not say why.",
  Pneumothorax: "The model flagged a possible air pocket outside the lung.",
  Edema: "The model flagged a pattern that can be seen with extra fluid in the lungs.",
  Emphysema: "The model flagged a pattern sometimes seen with damage to the lung air sacs.",
  Fibrosis: "The model flagged a pattern that can be seen with scarring in lung tissue.",
  Effusion: "The model flagged a possible fluid collection around a lung.",
  Pneumonia: "The model flagged a pattern that can be seen with lung infection, among other causes.",
  Pleural_Thickening: "The lining around a lung may look thicker than usual.",
  Cardiomegaly: "The heart may look larger than expected in this image.",
  Nodule: "The model flagged a small spot in the lung for review.",
  Mass: "The model flagged a larger area in the lung for review.",
  Hernia: "The model flagged a possible area of tissue in an unusual position in the chest.",
  "Lung Lesion": "The model flagged an unusual-looking area in the lung for review.",
  Fracture: "The model flagged a possible break in a bone visible in the image.",
  "Lung Opacity": "An area of the lung looks whiter than expected; many things can cause this.",
  "Enlarged Cardiomediastinum": "The heart or central area of the chest may look wider than expected."
};

const findingEducation = {
  "No Finding": "The model did not flag one of its listed observations. This does not prove that the X-ray is normal.",
  "Support Devices": "This label refers to visible medical equipment, such as a tube. It is not a disease.",
  "Pleural Effusion": "Fluid in the space between a lung and the chest wall. An X-ray label alone cannot show why the fluid is there.",
  Cardiomegaly: "A larger-than-usual heart outline on an X-ray. It can have different causes and needs review with the full image and health history.",
  "Lung Opacity": "A general term for an area that looks whiter on the X-ray. Infection, fluid, scarring, and other causes can look similar.",
  Effusion: "Fluid in the space between a lung and the chest wall. An X-ray label alone cannot show why the fluid is there.",
  Atelectasis: "A small or larger part of a lung is not fully open. It can happen for several reasons and is not the same as air outside the lung.",
  Consolidation: "Air spaces in part of a lung may be filled with fluid or other material. Infection is one possible cause, but not the only one.",
  "Lung Lesion": "A broad term for an unusual-looking area in the lung. It does not name a specific disease.",
  Mass: "A larger area or growth seen in the lung. Imaging and clinical review are needed to determine what it is.",
  Nodule: "A small spot in the lung. Many nodules are not cancer, but a clinician may recommend follow-up based on the full case.",
  Fibrosis: "Scarring in lung tissue. This model label does not show how much scarring there is or what caused it.",
  "Enlarged Cardiomediastinum": "The heart and central chest outline may look wider. Positioning and other factors can affect how it appears.",
  Pneumothorax: "Air in the space between a lung and the chest wall, which can make part or all of the lung collapse.",
  Infiltration: "A vague X-ray term for a hazy or denser area. It does not identify a cause by itself.",
  Emphysema: "Long-term damage to the lung air sacs. A chest X-ray model score cannot confirm emphysema on its own.",
  Pleural_Thickening: "Thickening or scarring of the thin lining around the lungs. It can have more than one cause.",
  Fracture: "A break in a bone. The model may flag this, but the image needs a clinician's review.",
  Edema: "Extra fluid in lung tissue. It can be related to heart problems or other causes and requires clinical assessment.",
  Pneumonia: "An infection in lung tissue. A model score is not enough to tell whether someone has pneumonia.",
  Hernia: "Tissue from the abdomen may move through an opening into the chest. This is one possible meaning of the X-ray label."
};

const heatmapFindings = [
  "Cardiomegaly", "Lung Opacity", "Effusion", "Atelectasis", "Consolidation",
  "Lung Lesion", "Mass", "Nodule", "Fibrosis", "Enlarged Cardiomediastinum",
  "Pneumothorax", "Infiltration", "Emphysema", "Pleural Thickening", "Fracture",
  "Edema", "Pneumonia"
];

async function looksLikeColorPhoto(file) {
  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 80;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let colorful = 0;
    let sampled = 0;
    for (let i = 0; i < pixels.length; i += 16) {
      const max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
      const min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (max - min > 38) colorful += 1;
      sampled += 1;
    }
    return colorful / sampled > 0.28;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

const explainFinding = label => plainLanguageFinding[label]
  || "The computer marked this area for a radiologist to review.";

const relatedCondition = {
  "No Finding": "No listed finding was flagged; this does not rule out a health problem.",
  "Support Devices": "A visible medical device; this is not a disease label.",
  "Pleural Effusion": "Pleural effusion (fluid around a lung); this model score does not confirm it.",
  Cardiomegaly: "Enlarged heart (cardiomegaly); this model score does not confirm it.",
  "Lung Opacity": "No single disease; several conditions can cause a lung opacity.",
  Effusion: "Pleural effusion (fluid around a lung); this model score does not confirm it.",
  Atelectasis: "Atelectasis (part of a lung not fully expanded); this score does not confirm it.",
  Consolidation: "A lung consolidation pattern; pneumonia is one possible cause, among others.",
  "Lung Lesion": "No single disease; lesion is a general term for an unusual area.",
  Mass: "A lung mass; the X-ray score cannot tell what the mass is.",
  Nodule: "A lung nodule; the X-ray score cannot determine its cause.",
  Fibrosis: "Pulmonary fibrosis (lung scarring); this model score does not confirm it.",
  "Enlarged Cardiomediastinum": "An enlarged heart or central chest outline; this label is not a specific disease.",
  Pneumothorax: "Pneumothorax (air around a lung); this model score does not confirm it.",
  Infiltration: "No single disease; infiltration is a broad X-ray description.",
  Emphysema: "Emphysema; this model score does not confirm the condition.",
  Pleural_Thickening: "Pleural thickening (a thicker lung lining); this model score does not confirm it.",
  Fracture: "A possible fracture (broken bone); this model score does not confirm it.",
  Edema: "Pulmonary edema (extra fluid in lung tissue); this model score does not confirm it.",
  Pneumonia: "Pneumonia is one possible explanation; this model score does not confirm infection.",
  Hernia: "A possible chest-area hernia; this model score does not confirm it."
};

const teluguFindingInfo = {
  "No Finding": { name: "ప్రత్యేక సూచన గుర్తించబడలేదు", short: "మోడల్ జాబితాలోని సూచనను గుర్తించలేదు; దీనితో ఎక్స్-రే పూర్తిగా సాధారణమని నిర్ధారణ కాదు.", related: "జాబితాలో సూచన గుర్తించబడలేదు; ఆరోగ్య సమస్య లేదని దీని అర్థం కాదు.", education: "మోడల్ పరిశీలించిన లేబుళ్లలో ఏదీ గుర్తించలేదు. అయినా ఎక్స్-రే సాధారణమని ఇది నిరూపించదు." },
  "Support Devices": { name: "వైద్య పరికరం కనిపించడం", short: "చిత్రంలో గొట్టం లేదా ఇతర వైద్య పరికరం కనిపించవచ్చు.", related: "కనిపించే వైద్య పరికరం; ఇది వ్యాధి కాదు.", education: "గొట్టం వంటి వైద్య పరికరాలు చిత్రంలో కనిపించడాన్ని ఈ లేబుల్ సూచిస్తుంది. ఇది వ్యాధి కాదు." },
  "Pleural Effusion": { name: "ఊపిరితిత్తి చుట్టూ ద్రవం", short: "ఊపిరితిత్తి చుట్టూ ద్రవం ఉండవచ్చని మోడల్ సూచించింది.", related: "ప్లూరల్ ఎఫ్యూషన్; ఈ స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తి మరియు ఛాతీ గోడ మధ్య ఖాళీలో ద్రవం. దాని కారణాన్ని ఈ స్కోరు చెప్పదు." },
  Cardiomegaly: { name: "గుండె పరిమాణం పెరగడం", short: "ఎక్స్-రేలో గుండె సాధారణం కంటే పెద్దగా కనిపించవచ్చు.", related: "గుండె పెద్దగా కనిపించడం; ఈ స్కోరు దాన్ని నిర్ధారించదు.", education: "ఎక్స్-రేలో గుండె పెద్దగా కనిపించడం. కారణం తెలుసుకోవాలంటే పూర్తి చిత్రాన్ని, ఆరోగ్య చరిత్రను వైద్యుడు పరిశీలించాలి." },
  "Lung Opacity": { name: "ఊపిరితిత్తిలో తెల్లటి ప్రాంతం", short: "ఊపిరితిత్తిలో ఒక ప్రాంతం తెల్లగా కనిపించవచ్చు; దీనికి అనేక కారణాలు ఉండవచ్చు.", related: "ఒకే వ్యాధిని చెప్పలేం; అనేక పరిస్థితులు ఇలాంటి తెల్లటి ప్రాంతాన్ని కలిగించవచ్చు.", education: "ఎక్స్-రేలో తెల్లగా కనిపించే ప్రాంతానికి ఇన్ఫెక్షన్, ద్రవం, మచ్చ కణజాలం వంటి అనేక కారణాలు ఉండవచ్చు." },
  Effusion: { name: "ఊపిరితిత్తి చుట్టూ ద్రవం", short: "ఊపిరితిత్తి చుట్టూ ద్రవం ఉండవచ్చని మోడల్ సూచించింది.", related: "ప్లూరల్ ఎఫ్యూషన్ (ఊపిరితిత్తి చుట్టూ ద్రవం); ఈ స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తి మరియు ఛాతీ గోడ మధ్య ఖాళీలో ద్రవం. దాని కారణాన్ని ఈ స్కోరు చెప్పదు." },
  Atelectasis: { name: "ఊపిరితిత్తి భాగం పూర్తిగా విస్తరించకపోవడం", short: "ఊపిరితిత్తిలో కొంత భాగం పూర్తిగా తెరుచుకోకపోవచ్చు.", related: "ఎటెలెక్టాసిస్ (ఊపిరితిత్తి భాగం పూర్తిగా విస్తరించకపోవడం); స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తిలో కొంత లేదా ఎక్కువ భాగం పూర్తిగా తెరుచుకోకపోవడం. దీనికి అనేక కారణాలు ఉండవచ్చు." },
  Consolidation: { name: "ఊపిరితిత్తిలో దట్టమైన ప్రాంతం", short: "ఊపిరితిత్తిలో ఒక ప్రాంతం దట్టంగా కనిపించవచ్చు; దీనికి అనేక కారణాలు ఉండవచ్చు.", related: "ఊపిరితిత్తి దట్టంగా కనిపించడం; న్యుమోనియా ఒక కారణం మాత్రమే.", education: "ఊపిరితిత్తిలోని గాలి ఖాళీల్లో ద్రవం లేదా ఇతర పదార్థం చేరినట్లు కనిపించవచ్చు. ఇన్ఫెక్షన్ ఒక కారణం, కానీ ఒక్కటే కాదు." },
  "Lung Lesion": { name: "ఊపిరితిత్తిలో అసాధారణ ప్రాంతం", short: "ఊపిరితిత్తిలో అసాధారణంగా కనిపించే ప్రాంతాన్ని మోడల్ గుర్తించింది.", related: "ఒకే వ్యాధి కాదు; ఇది అసాధారణంగా కనిపించే ప్రాంతానికి సాధారణ పదం.", education: "ఊపిరితిత్తిలో అసాధారణంగా కనిపించే ప్రాంతానికి ఉపయోగించే సాధారణ పదం. ఇది ఒక నిర్దిష్ట వ్యాధిని సూచించదు." },
  Mass: { name: "ఊపిరితిత్తిలో పెద్ద గడ్డ లేదా ప్రాంతం", short: "ఊపిరితిత్తిలో పెద్ద ప్రాంతాన్ని మోడల్ గుర్తించింది.", related: "ఊపిరితిత్తిలో గడ్డ; అది ఏమిటో ఈ స్కోరు చెప్పదు.", education: "ఊపిరితిత్తిలో పెద్ద గడ్డ లేదా ప్రాంతం. అది ఏమిటో తెలుసుకోవడానికి వైద్య పరిశీలన అవసరం." },
  Nodule: { name: "ఊపిరితిత్తిలో చిన్న మచ్చ", short: "ఊపిరితిత్తిలో చిన్న మచ్చను మోడల్ గుర్తించింది.", related: "ఊపిరితిత్తిలో చిన్న నాడ్యూల్; దాని కారణాన్ని ఈ స్కోరు చెప్పదు.", education: "ఊపిరితిత్తిలో చిన్న మచ్చ. చాలా కారణాలు ఉండవచ్చు; తదుపరి పరీక్ష అవసరమా అనేది వైద్యుడు నిర్ణయిస్తారు." },
  Fibrosis: { name: "ఊపిరితిత్తిలో మచ్చ కణజాలం", short: "ఊపిరితిత్తిలో మచ్చ కణజాలం ఉండే నమూనాను మోడల్ గుర్తించింది.", related: "పల్మనరీ ఫైబ్రోసిస్ (ఊపిరితిత్తిలో మచ్చ కణజాలం); స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తి కణజాలంలో మచ్చలు ఏర్పడటం. ఈ స్కోరు ఎంత ఉందో లేదా కారణమేమిటో చెప్పదు." },
  "Enlarged Cardiomediastinum": { name: "గుండె లేదా ఛాతీ మధ్య భాగం వెడల్పుగా కనిపించడం", short: "గుండె లేదా ఛాతీ మధ్య భాగం వెడల్పుగా కనిపించవచ్చు.", related: "గుండె లేదా మధ్య ఛాతీ ఆకారం పెద్దగా కనిపించడం; ఇది ఒక నిర్దిష్ట వ్యాధి కాదు.", education: "గుండె మరియు ఛాతీ మధ్య భాగం వెడల్పుగా కనిపించవచ్చు. శరీర స్థానం వంటి అంశాలు కూడా ప్రభావితం చేయవచ్చు." },
  Pneumothorax: { name: "ఊపిరితిత్తి బయట గాలి", short: "ఊపిరితిత్తి బయట గాలి ఉండవచ్చని మోడల్ సూచించింది.", related: "న్యూమోథోరాక్స్ (ఊపిరితిత్తి చుట్టూ గాలి); స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తి మరియు ఛాతీ గోడ మధ్య గాలి చేరడం వల్ల ఊపిరితిత్తి కొంత లేదా పూర్తిగా కుంచించుకోవచ్చు." },
  Infiltration: { name: "ఊపిరితిత్తిలో మసక ప్రాంతం", short: "ఒక ప్రాంతం దట్టంగా కనిపించవచ్చు; ఈ పదం కారణం చెప్పదు.", related: "ఒకే వ్యాధి కాదు; ఇది సాధారణ ఎక్స్-రే వివరణ.", education: "ఎక్స్-రేలో మసకగా లేదా దట్టంగా కనిపించే ప్రాంతానికి వాడే సాధారణ పదం. కారణాన్ని ఇది గుర్తించదు." },
  Emphysema: { name: "ఊపిరితిత్తి గాలి సంచులకు నష్టం", short: "ఊపిరితిత్తి గాలి సంచులకు నష్టం ఉండే నమూనాను మోడల్ గుర్తించింది.", related: "ఎంఫిసీమా; ఈ మోడల్ స్కోరు దాన్ని నిర్ధారించదు.", education: "ఊపిరితిత్తిలోని గాలి సంచులకు దీర్ఘకాలిక నష్టం. ఈ స్కోరు ఒక్కటే ఎంఫిసీమాను నిర్ధారించదు." },
  Pleural_Thickening: { name: "ఊపిరితిత్తి పొర మందంగా కనిపించడం", short: "ఊపిరితిత్తి చుట్టూ ఉన్న పొర మందంగా కనిపించవచ్చు.", related: "ప్లూరల్ మందం (ఊపిరితిత్తి పొర మందం); స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తి చుట్టూ ఉన్న పలుచని పొర మందంగా లేదా మచ్చలతో కనిపించవచ్చు. దీనికి అనేక కారణాలు ఉండవచ్చు." },
  Fracture: { name: "ఎముక విరుగు", short: "చిత్రంలో కనిపించే ఎముకలో విరుగు ఉండవచ్చని మోడల్ గుర్తించింది.", related: "ఎముక విరుగు ఉండవచ్చు; ఈ స్కోరు నిర్ధారణ కాదు.", education: "ఎముకలో విరుగు. చిత్రాన్ని వైద్యుడు పరిశీలించాలి." },
  Edema: { name: "ఊపిరితిత్తిలో అదనపు ద్రవం", short: "ఊపిరితిత్తిలో అదనపు ద్రవం ఉండే నమూనాను మోడల్ గుర్తించింది.", related: "పల్మనరీ ఎడిమా (ఊపిరితిత్తి కణజాలంలో ద్రవం); స్కోరు నిర్ధారణ కాదు.", education: "ఊపిరితిత్తి కణజాలంలో అదనపు ద్రవం. గుండె సమస్యలతో సహా అనేక కారణాలు ఉండవచ్చు." },
  Pneumonia: { name: "న్యుమోనియా", short: "ఊపిరితిత్తి ఇన్ఫెక్షన్‌లో కనిపించే నమూనాను మోడల్ గుర్తించింది; ఇతర కారణాలూ ఉండవచ్చు.", related: "న్యుమోనియా ఒక అవకాశం మాత్రమే; ఈ స్కోరు ఇన్ఫెక్షన్‌ను నిర్ధారించదు.", education: "ఊపిరితిత్తి కణజాలంలో ఇన్ఫెక్షన్. మోడల్ స్కోరు ఒక్కటే న్యుమోనియాను నిర్ధారించదు." },
  Hernia: { name: "ఛాతీ ప్రాంతంలో కణజాలం స్థానచలనం", short: "ఛాతీలో కణజాలం అసాధారణ స్థానంలో ఉండవచ్చని మోడల్ గుర్తించింది.", related: "ఛాతీ ప్రాంత హెర్నియా ఉండవచ్చు; ఈ స్కోరు నిర్ధారణ కాదు.", education: "ఉదర భాగంలోని కణజాలం ఓ తెరువు ద్వారా ఛాతీ వైపు కదలవచ్చు. ఈ మోడల్ లేబుల్ ఒక్కటే నిర్ధారణ కాదు." }
};

function UI({ currentPatient }) {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);
  const [draftId, setDraftId] = useState(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftSaveMessage, setDraftSaveMessage] = useState("");
  const [draftGenerationNote, setDraftGenerationNote] = useState("");
  const [savedDrafts, setSavedDrafts] = useState([]);
  const [heatmapLabel, setHeatmapLabel] = useState("");
  const [heatmapUrl, setHeatmapUrl] = useState("");
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [heatmapError, setHeatmapError] = useState("");
  const [telugu, setTelugu] = useState(false);

  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [reviewerName, setReviewerName] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [scanSaveMessage, setScanSaveMessage] = useState("");

  const rankedFindings = result
    ? Object.entries(result.findings_scores).sort((a, b) => Number(b[1]) - Number(a[1]))
    : [];
  const detectedFindings = rankedFindings.filter(([label, score]) =>
    result?.reference_cutoffs?.[label] !== undefined && Number(score) >= Number(result.reference_cutoffs[label])
  );
  const findingName = label => telugu ? teluguFindingInfo[label]?.name || label : label.replaceAll("_", " ");
  const findingShort = label => telugu ? teluguFindingInfo[label]?.short || explainFinding(label) : explainFinding(label);

  const handleXrayFileChange = async event => {
    const selectedFile = event.target.files?.[0] || null;
    setFile(null);
    setResult(null);
    setDraft(null);
    setHeatmapUrl("");
    setHeatmapLabel("");
    setHeatmapError("");
    setError("");
    setScanSaveMessage("");
    if (!selectedFile) return;
    if (await looksLikeColorPhoto(selectedFile)) {
      setError("This looks like a regular color photo, not a chest X-ray. Please select a chest X-ray image.");
      event.target.value = "";
      return;
    }
    setFile(selectedFile);
  };

  // Load registered patients
  const loadPatients = async () => {
    try {
      const response = await fetch(`${API}/api/patients`);

      if (!response.ok) {
        throw new Error("Unable to load patients");
      }

      const allPatients = await response.json();
      const data = currentPatient
        ? allPatients.filter(patient => patient.patient_id === currentPatient.patient_id)
        : allPatients;
      setPatients(data);

      if (data.length === 0) {
        setPatientId("");
        setPatientName("");
        return;
      }

      // Keep selected patient if still registered
      const selected = data.find(
        p => p.patient_id === patientId
      );

      if (selected) {
        setPatientName(selected.name);
      } else {
        setPatientId(data[0].patient_id);
        setPatientName(data[0].name);
      }

    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  useEffect(() => {
    if (!patientId) {
      setSavedDrafts([]);
      return;
    }
    fetch(`${API}/api/patients/${patientId}/reports`)
      .then(response => response.ok ? response.json() : [])
      .then(reports => setSavedDrafts(reports.filter(report => report.status === "draft")))
      .catch(() => setSavedDrafts([]));
  }, [patientId]);

  useEffect(() => () => {
    if (heatmapUrl) URL.revokeObjectURL(heatmapUrl);
  }, [heatmapUrl]);

  // Change selected patient
  const handlePatientChange = (id) => {
    setPatientId(id);

    const selected = patients.find(
      p => p.patient_id === id
    );

    setPatientName(selected ? selected.name : "");
    setResult(null);
    setDraft(null);
    setDraftId(null);
    setDraftSaved(false);
    setDraftSaveMessage("");
    setHeatmapUrl("");
    setHeatmapLabel("");
    setScanSaveMessage("");
    setError("");
  };

  // Step 1: Analyze X-ray and save scan history
  const uploadImage = async () => {
    if (!file) {
      setError("Please select an X-ray image");
      return;
    }

    if (!patientId) {
      setError("Please register and select a patient first");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setLoading(true);
    setError("");
    setResult(null);
    setDraft(null);
    setDraftId(null);
    setDraftSaved(false);
    setDraftSaveMessage("");
    setHeatmapUrl("");
    setScanSaveMessage("");

    try {
      // Analyze X-ray
      const response = await fetch(
        `${API}/api/analyze`,
        {
          method: "POST",
          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Analysis failed");
      }

      const topFinding = Object.entries(data.findings_scores)
        .sort((a, b) => Number(b[1]) - Number(a[1]))[0];
      setHeatmapLabel(topFinding?.[0] || "");
      setResult(data);

      // Save scan in database
      const saveResponse = await fetch(
        `${API}/api/scans/save`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            patient_id: patientId,
            scan_date: new Date().toISOString().slice(0, 10),
            findings_scores: data.findings_scores,
            heatmaps: data.heatmaps || []
          })
        }
      );

      const saveData = await saveResponse.json();

      if (!saveResponse.ok) {
        throw new Error(
          "Analysis completed, but scan history save failed: " +
          (saveData.detail || "Unknown error")
        );
      }

      setResult(current => ({ ...current, report_id: saveData.report_id || saveData.scan_id }));
      setScanSaveMessage("Scan saved successfully.");

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const generateHeatmap = async () => {
    if (!file || !heatmapLabel) return;
    setHeatmapLoading(true);
    setHeatmapError("");
    setHeatmapUrl("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("pathology", heatmapLabel);
      const response = await fetch(`${API}/api/analyze/heatmap`, {
        method: "POST",
        body: formData
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Heat map generation failed");
      }
      setHeatmapUrl(URL.createObjectURL(await response.blob()));
    } catch (err) {
      setHeatmapError(err.message);
    } finally {
      setHeatmapLoading(false);
    }
  };

  // Step 2: Generate LLM report draft
  const generateDraft = async () => {
    if (!result) return;

    setLoading(true);
    setError("");
    setDraftGenerationNote("");

    try {
      const response = await fetch(
        `${API}/api/reports/draft`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            patient_id: patientId,
            scan_date: new Date().toISOString().slice(0, 10),
            findings_scores: result.findings_scores
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Draft generation failed"
        );
      }

      const report = data.report;
      setDraftGenerationNote(report.generation_mode === "template"
        ? "Draft created with the built-in educational template because the AI report service was unavailable."
        : "Draft generated. A qualified radiologist should review it.");
      const scoredFindingLines = Object.entries(result.findings_scores)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .map(([label, score]) =>
          `Possible finding: ${label.replaceAll("_", " ")}\nX-ray score: ${Number(score).toFixed(4)}\nIn simple words: ${explainFinding(label)}\nPossible related condition: ${relatedCondition[label] || "No single disease can be determined from this score."}\nThis score does not confirm a disease.`
        );

      setDraft({
        title: "MedVision AI Educational X-ray Report",
        findings: [
          "The computer looked for patterns in the X-ray. These scores do not confirm that you have a condition.",
          "POSSIBLE FINDINGS FOR A HEALTH PROFESSIONAL TO REVIEW",
          ...scoredFindingLines,
          "",
          "Plain-language summary",
          ...report.findings
        ].join("\n"),
        impression: report.impression,
        limitations: report.limitations
      });
      setDraftId(null);
      setDraftSaved(false);
      setDraftSaveMessage("");

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateDraft = (field, value) => {
    setDraft(current => ({ ...current, [field]: value }));
    setDraftSaved(false);
    setDraftSaveMessage("Draft has unsaved edits.");
  };

  const saveDraft = async () => {
    if (!draft) return;
    setLoading(true);
    setError("");
    setDraftSaveMessage("");
    try {
      const response = await fetch(`${API}/api/reports/drafts/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draft_id: draftId,
          patient_id: patientId,
          scan_date: new Date().toISOString().slice(0, 10),
          title: draft.title,
          findings: draft.findings,
          impression: draft.impression,
          limitations: draft.limitations
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save draft");
      setDraftId(data.draft_id);
      setDraftSaved(true);
      setDraftSaveMessage("Draft saved to this patient’s report history.");
      const historyResponse = await fetch(`${API}/api/patients/${patientId}/reports`);
      if (historyResponse.ok) {
        const reports = await historyResponse.json();
        setSavedDrafts(reports.filter(report => report.status === "draft"));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resumeDraft = (saved) => {
    setDraft({
      title: saved.title,
      findings: saved.findings,
      impression: saved.impression,
      limitations: saved.limitations
    });
    setDraftId(saved.id);
    setDraftSaved(true);
    setDraftSaveMessage("Saved draft loaded. Save changes before downloading.");
    setError("");
  };

  // Step 3: Download reviewed PDF
  const downloadPDF = async () => {
    if (!draft) return;

    if (!draftId || !draftSaved) {
      setError("Save the latest draft before downloading the PDF.");
      return;
    }

    if (!reviewerName.trim()) {
      setError("Enter reviewer name before downloading");
      return;
    }

    if (!patientId) {
      setError("Please select a patient");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/reports/pdf`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            title: draft.title,
            patient_id: patientId,
            patient_name: patientName,
            scan_date: new Date().toISOString().slice(0, 10),
            findings: draft.findings,
            impression: draft.impression,
            limitations: draft.limitations,
            reviewer_name: reviewerName,
            draft_id: draftId
          })
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(
          data.detail || "PDF generation failed"
        );
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `MedVision_Report_${patientId}_${new Date().toISOString().slice(0, 10)}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
      setDraftId(null);
      setDraftSaved(false);
      setDraftSaveMessage("Reviewed report downloaded and saved to patient history.");
      const historyResponse = await fetch(`${API}/api/patients/${patientId}/reports`);
      if (historyResponse.ok) {
        const reports = await historyResponse.json();
        setSavedDrafts(reports.filter(saved => saved.status === "draft"));
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">

      <main>

        {/* Patient Selection */}
        <section className="card">
          <h2>Select Registered Patient</h2>

          <button
            type="button"
            onClick={loadPatients}
            disabled={loading}
          >
            Refresh Patient List
          </button>

          <label>Patient</label>

          <select
            value={patientId}
            onChange={(e) =>
              handlePatientChange(e.target.value)
            }
          >
            <option value="">Select Patient</option>

            {patients.map(patient => (
              <option
                key={patient.patient_id}
                value={patient.patient_id}
              >
                {patient.name} - {patient.patient_id}
              </option>
            ))}
          </select>

          <p>Patient ID: {patientId || "Not selected"}</p>
          <p>Patient Name: {patientName || "Not selected"}</p>

          {patients.length === 0 && (
            <p className="warning">
              No patients found. Register a patient first.
            </p>
          )}
        </section>

        {/* X-ray Upload */}
        <section className="card">
          <h2>Upload a Chest X-ray</h2>

          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={handleXrayFileChange}
          />

          {file && <ThermalXrayPreview file={file} />}

          <button
            onClick={uploadImage}
            disabled={loading || !patientId}
          >
            {loading ? "Processing..." : "Analyze X-Ray"}
          </button>

          {scanSaveMessage && (
            <p className="success">
              {scanSaveMessage}
            </p>
          )}

        </section>

        {/* AI Results */}
        {result && (
          <section className="card">
            <div className="analysis-section-heading">
              <h2>{telugu ? "పరిశీలనకు గుర్తించిన అసాధారణ సూచనలు" : "Possible abnormalities for review"}</h2>
              <button type="button" className="language-toggle" onClick={() => setTelugu(value => !value)}>
                {telugu ? "View in English" : "తెలుగులో చూడండి"}
              </button>
            </div>

            <p>{result.status} · {result.model}</p>
            <p>{telugu
              ? "ఇవి మోడల్ సూచనలు మాత్రమే. ఎక్కువ స్కోరు వచ్చినవి ముందుగా చూపబడ్డాయి. స్కోర్లు వ్యాధి నిర్ధారణలు కావు, అనారోగ్యం వచ్చే అవకాశాన్ని చూపవు."
              : "These are the model’s findings, ranked from higher X-ray score to lower. They are not confirmed diseases, and scores are not chances of illness."}</p>

            <div className="flagged-findings">
              {detectedFindings.length ? detectedFindings.map(([label, score]) => (
                <article className="flagged-finding" key={label}>
                  <div>
                    <h3>{findingName(label)}</h3>
                    <p>{findingShort(label)}</p>
                  </div>
                  <strong>{telugu ? "ఎక్స్-రే స్కోరు" : "Model score"}: {Number(score).toFixed(4)}</strong>
                </article>
              )) : <p>No significant abnormality detected by the model at its reference cutoff.</p>}
            </div>

            <section className="possible-conditions" aria-labelledby="possible-conditions-title">
              <h3 id="possible-conditions-title">Possible related diseases and conditions</h3>
              <p className="disease-info-intro">
                These are examples of conditions that may be associated with a finding. They are not diagnoses. Model scores are not disease probabilities or clinical normal ranges.
              </p>
              <p className="disease-info-intro">
                {Object.keys(result.reference_cutoffs || {}).length > 0
                  ? "Model reference cutoff: 0.5000. The published TorchXRayVision operating point is normalized to 0.5 for each supported label; this is a model comparison point, not a medical threshold."
                  : "No validated reference cutoff is available for the active model checkpoint, so scores are shown without a cutoff comparison."}
                {Object.keys(result.reference_cutoffs || {}).length > 0 && <> <a href="https://github.com/mlmed/torchxrayvision/blob/main/torchxrayvision/models.py" target="_blank" rel="noreferrer">View model reference</a></>}
              </p>
              <div className="possible-conditions-list">
                {rankedFindings.map(([label, score]) => (
                  <article key={label}>
                    <div>
                      <strong>{findingName(label)}</strong>
                      <p>{relatedCondition[label] || "This finding can have several explanations and needs clinician review."}</p>
                      <p className="score-comparison">
                        {result.reference_cutoffs?.[label] !== undefined
                          ? `Model cutoff: ${Number(result.reference_cutoffs[label]).toFixed(4)} · ${Number(score) >= Number(result.reference_cutoffs[label]) ? "At or above cutoff" : "Below cutoff"}`
                          : "Model cutoff: unavailable"}
                      </p>
                    </div>
                    <span>X-ray score: {Number(score).toFixed(4)}</span>
                  </article>
                ))}
              </div>
            </section>

            <details className="disease-info">
              <summary>{telugu ? "ఈ సూచనలు మరియు పరిస్థితుల గురించి" : "About these possible findings and conditions"}</summary>
              <p className="disease-info-intro">
                {telugu ? "ఇవి మోడల్ లేబుళ్లకు సంబంధించిన సాధారణ వివరణలు మాత్రమే. వీటిలో ఏదైనా మీకు ఉందని దీని అర్థం కాదు. మీ ఎక్స్-రేను వైద్యుడు పరిశీలించాలి." :
                "These are general explanations of the model’s labels, not statements that you have any of these conditions. A chest X-ray report and a health professional are needed to interpret an individual image."}
              </p>
              <div className="disease-info-grid">
                {rankedFindings.map(([label]) => (
                  <article key={label}>
                    <h3>{findingName(label)}</h3>
                    <p>{telugu ? teluguFindingInfo[label]?.education || findingEducation[label] || explainFinding(label) : findingEducation[label] || explainFinding(label)}</p>
                  </article>
                ))}
              </div>
              <a href="https://medlineplus.gov/ency/article/003804.htm" target="_blank" rel="noreferrer">
                MedlinePlus: what a chest X-ray can show
              </a>
            </details>

            <details className="all-findings">
              <summary>{telugu ? `మొత్తం ${rankedFindings.length} సూచనలు మరియు స్కోర్లు చూపించు` : `Show all ${rankedFindings.length} findings and scores`}</summary>
              {rankedFindings.map(
              ([label, score]) => (
                <div className="finding" key={label}>
                  <span><strong>{findingName(label)}</strong><br />{findingShort(label)}</span>
                  <strong className="model-score">{telugu ? "ఎక్స్-రే స్కోరు" : "X-ray score"}: {Number(score).toFixed(4)}</strong>
                </div>
              )
            )}
            </details>

            <p className="warning">
              AI findings are estimates, not a real diagnosis. Please consult a doctor or qualified radiologist to interpret the X-ray.
            </p>

            <button
              onClick={generateDraft}
              disabled={loading}
            >
              {loading ? "Generating report draft..." : "Generate Report Draft"}
            </button>
            {draftGenerationNote && <p className="warning" role="status">{draftGenerationNote}</p>}
          </section>
        )}

        {result && <ExplainabilityGallery heatmaps={result.heatmaps} file={file} reportId={result.report_id} />}
        {result && <ReferenceComparison result={result} />}

        {savedDrafts.length > 0 && (
          <section className="card">
            <h2>Saved report drafts</h2>
            {savedDrafts.map(saved => (
              <div className="finding" key={saved.id}>
                <span>{saved.title} · {saved.scan_date}</span>
                <button type="button" onClick={() => resumeDraft(saved)}>Open draft</button>
              </div>
            ))}
          </section>
        )}

        {/* LLM Report Draft */}
        {draft && (
          <section className="card">
            <h2>Easy-to-read report draft</h2>

            <p className="warning">
              This computer-written summary may be wrong or incomplete. It cannot diagnose illness or replace a radiologist’s review.
            </p>

            <label>Report Title</label>
            <input
              value={draft.title}
              onChange={(e) => updateDraft("title", e.target.value)}
            />

            <label>What the computer noticed</label>
            <textarea
              rows="7"
              value={draft.findings}
              onChange={(e) => updateDraft("findings", e.target.value)}
            />

            <label>Short summary in everyday language</label>
            <textarea
              rows="4"
              value={draft.impression}
              onChange={(e) => updateDraft("impression", e.target.value)}
            />

            <label>What this report cannot tell you</label>
            <textarea
              rows="3"
              value={draft.limitations}
              onChange={(e) => updateDraft("limitations", e.target.value)}
            />

            <label>Reviewer Name</label>
            <input
              value={reviewerName}
              onChange={(e) =>
                setReviewerName(e.target.value)
              }
              placeholder="Enter reviewer name"
            />

            <button type="button" onClick={saveDraft} disabled={loading}>
              {loading ? "Saving..." : draftSaved ? "Save Draft Changes" : "Save Report Draft"}
            </button>
            {draftSaveMessage && <p className={draftSaved ? "success" : "warning"}>{draftSaveMessage}</p>}

            <button
              onClick={downloadPDF}
              disabled={loading || !draftSaved}
            >
              {loading ? "Generating PDF..." : "Download PDF Report"}
            </button>
          </section>
        )}

        {error && (
          <p className="error">{error}</p>
        )}

      </main>
    </div>
  );
}

export default UI;
