export interface LabValueItem {
  test: string;
  siRange: string;
  range: string;
}

export interface LabValueCategory {
  category: string;
  items: LabValueItem[];
}

export const LAB_VALUE_CATEGORIES: LabValueCategory[] = [
  {
    category: 'Serum Electrolytes & Renal',
    items: [
      { test: 'Sodium (Na+)', siRange: '135–145 mmol/L', range: '135–145 mEq/L' },
      { test: 'Potassium (K+)', siRange: '3.5–5.0 mmol/L', range: '3.5–5.0 mEq/L' },
      { test: 'Chloride (Cl-)', siRange: '98–107 mmol/L', range: '98–107 mEq/L' },
      { test: 'Bicarbonate (HCO3-)', siRange: '22–28 mmol/L', range: '22–28 mEq/L' },
      { test: 'Anion gap', siRange: '8–12 mmol/L', range: '8–12 mEq/L' },
      { test: 'Calcium, total', siRange: '2.15–2.55 mmol/L', range: '8.6–10.2 mg/dL' },
      { test: 'Calcium, ionized', siRange: '1.15–1.32 mmol/L', range: '4.6–5.3 mg/dL' },
      { test: 'Magnesium (Mg2+)', siRange: '0.70–1.00 mmol/L', range: '1.7–2.4 mg/dL' },
      { test: 'Phosphate (PO4)', siRange: '0.80–1.45 mmol/L', range: '2.5–4.5 mg/dL' },
      { test: 'Urea (BUN)', siRange: '2.5–7.5 mmol/L', range: '7–21 mg/dL' },
      { test: 'Creatinine (male)', siRange: '62–106 µmol/L', range: '0.7–1.2 mg/dL' },
      { test: 'Creatinine (female)', siRange: '44–88 µmol/L', range: '0.5–1.0 mg/dL' },
      { test: 'Osmolality, serum', siRange: '275–295 mmol/kg', range: '275–295 mOsm/kg' },
      { test: 'Uric acid', siRange: '180–420 µmol/L', range: '3.0–7.0 mg/dL' },
    ],
  },
  {
    category: 'Hematology (CBC) & Iron Studies',
    items: [
      { test: 'Hemoglobin (male)', siRange: '135–175 g/L', range: '13.5–17.5 g/dL' },
      { test: 'Hemoglobin (female)', siRange: '120–160 g/L', range: '12.0–16.0 g/dL' },
      { test: 'Hematocrit (male)', siRange: '0.41–0.53 L/L', range: '41–53%' },
      { test: 'Hematocrit (female)', siRange: '0.36–0.46 L/L', range: '36–46%' },
      { test: 'MCV', siRange: '80–100 fL', range: '80–100 µm³' },
      { test: 'WBC', siRange: '4.0–11.0 ×10⁹/L', range: '4,000–11,000 /µL' },
      { test: 'Platelets', siRange: '150–400 ×10⁹/L', range: '150,000–400,000 /µL' },
      { test: 'Reticulocytes', siRange: '0.5–2.0%', range: '0.5–2.0%' },
      { test: 'ESR (male / female)', siRange: '<15 / <20 mm/h', range: '<15 / <20 mm/h' },
      { test: 'CRP', siRange: '<5 mg/L', range: '<0.5 mg/dL' },
      { test: 'Ferritin (male)', siRange: '30–300 µg/L', range: '30–300 ng/mL' },
      { test: 'Ferritin (female)', siRange: '15–200 µg/L', range: '15–200 ng/mL' },
      { test: 'Serum iron', siRange: '10–30 µmol/L', range: '55–165 µg/dL' },
      { test: 'TIBC', siRange: '45–75 µmol/L', range: '250–420 µg/dL' },
      { test: 'Vitamin B12', siRange: '150–650 pmol/L', range: '200–900 pg/mL' },
      { test: 'Folate, RBC', siRange: '>340 nmol/L', range: '>150 ng/mL' },
    ],
  },
  {
    category: 'Coagulation',
    items: [
      { test: 'PT', siRange: '11–14 s', range: '11–14 s' },
      { test: 'INR', siRange: '0.9–1.2', range: '0.9–1.2' },
      { test: 'aPTT', siRange: '25–35 s', range: '25–35 s' },
      { test: 'Fibrinogen', siRange: '2.0–4.0 g/L', range: '200–400 mg/dL' },
      { test: 'D-dimer', siRange: '<500 µg/L FEU', range: '<0.5 µg/mL FEU' },
    ],
  },
  {
    category: 'Liver & Pancreas',
    items: [
      { test: 'ALT', siRange: '7–40 U/L', range: '7–40 U/L' },
      { test: 'AST', siRange: '10–40 U/L', range: '10–40 U/L' },
      { test: 'ALP', siRange: '40–130 U/L', range: '40–130 U/L' },
      { test: 'GGT', siRange: '10–50 U/L', range: '10–50 U/L' },
      { test: 'Bilirubin, total', siRange: '3–17 µmol/L', range: '0.2–1.0 mg/dL' },
      { test: 'Bilirubin, direct', siRange: '0–5 µmol/L', range: '0.0–0.3 mg/dL' },
      { test: 'Albumin', siRange: '35–50 g/L', range: '3.5–5.0 g/dL' },
      { test: 'Total protein', siRange: '60–80 g/L', range: '6.0–8.0 g/dL' },
      { test: 'Amylase', siRange: '25–125 U/L', range: '25–125 U/L' },
      { test: 'Lipase', siRange: '10–60 U/L', range: '10–60 U/L' },
      { test: 'Ammonia', siRange: '12–47 µmol/L', range: '20–80 µg/dL' },
    ],
  },
  {
    category: 'Endocrine & Metabolic',
    items: [
      { test: 'Glucose, fasting', siRange: '3.9–5.6 mmol/L', range: '70–100 mg/dL' },
      { test: 'HbA1c', siRange: '<0.060 (<6.0%)', range: '<5.7%' },
      { test: 'TSH', siRange: '0.4–4.0 mIU/L', range: '0.4–4.0 mIU/L' },
      { test: 'Free T4', siRange: '10–22 pmol/L', range: '0.8–1.7 ng/dL' },
      { test: 'Total cholesterol', siRange: '<5.2 mmol/L', range: '<200 mg/dL' },
      { test: 'LDL cholesterol', siRange: '<2.6 mmol/L', range: '<100 mg/dL' },
      { test: 'HDL cholesterol', siRange: '>1.0 mmol/L', range: '>40 mg/dL' },
      { test: 'Triglycerides', siRange: '<1.7 mmol/L', range: '<150 mg/dL' },
      { test: '25-OH Vitamin D', siRange: '75–250 nmol/L', range: '30–100 ng/mL' },
      { test: 'Cortisol (morning)', siRange: '140–690 nmol/L', range: '5–25 µg/dL' },
    ],
  },
  {
    category: 'Cardiac & Arterial Blood Gas',
    items: [
      { test: 'Troponin I (hs)', siRange: '<14 ng/L', range: '<0.014 ng/mL' },
      { test: 'BNP', siRange: '<100 ng/L', range: '<100 pg/mL' },
      { test: 'NT-proBNP', siRange: '<125 ng/L', range: '<125 pg/mL' },
      { test: 'Lactate', siRange: '0.5–2.2 mmol/L', range: '4.5–20 mg/dL' },
      { test: 'pH (arterial)', siRange: '7.35–7.45', range: '7.35–7.45' },
      { test: 'PaCO2', siRange: '35–45 mmHg (4.7–6.0 kPa)', range: '35–45 mmHg' },
      { test: 'PaO2', siRange: '80–100 mmHg (10.7–13.3 kPa)', range: '80–100 mmHg' },
    ],
  },
  {
    category: 'CSF (Lumbar Puncture)',
    items: [
      { test: 'Opening pressure', siRange: '7–18 cmH2O', range: '70–180 mmH2O' },
      { test: 'WBC', siRange: '0–5 ×10⁶/L', range: '0–5 /µL' },
      { test: 'Protein', siRange: '0.15–0.45 g/L', range: '15–45 mg/dL' },
      { test: 'Glucose', siRange: '2.2–3.9 mmol/L (~2/3 serum)', range: '40–70 mg/dL' },
    ],
  },
];
