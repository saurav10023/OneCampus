// Fixed choices for the setup form, so nobody has to type them (typos were the main reason an
// official schedule did not show up).
//
// KEEP IN SYNC with the backend: BRANCHES and SECTIONS must equal the lists in
// Backend/src/utils/constants.js. If you add a branch there, add it here too.

export const BRANCHES = ["CSE", "AIML", "ECE", "EEE", "ME", "CE", "CHE", "BT"];
export const BRANCH_LABELS = {
  CSE: "Computer Science & Engg.",
  AIML: "AI & Machine Learning",
  ECE: "Electronics & Comm.",
  EEE: "Electrical & Electronics",
  ME: "Mechanical Engg.",
  CE: "Civil Engg.",
  CHE: "Chemical Engg.",
  BT: "Biotechnology",
};
export const formatBranchLabel = (code) => (BRANCH_LABELS[code] ? `${BRANCH_LABELS[code]} (${code})` : code);
export const SECTIONS = ["A", "B", "C", "D", "E", "F"];
export const SEMESTERS = ["Sem 1", "Sem 2", "Sem 3", "Sem 4", "Sem 5", "Sem 6", "Sem 7", "Sem 8"];
export const SECTION_HINT = "If you have no section, select A.";

// ---------------------------------------------------------------------------
// General College / University Fixed-Choice Library (used when campusMode === "general")
// ---------------------------------------------------------------------------

export const GENERAL_PROGRAM_OPTIONS = [
  // Engineering & Technology
  { value: "B.Tech CSE", label: "B.Tech Computer Science & Engg.", category: "Engineering & Tech" },
  { value: "B.Tech CSE (AI & ML)", label: "B.Tech CSE (AI & Machine Learning)", category: "Engineering & Tech" },
  { value: "B.Tech CSE (Data Science)", label: "B.Tech CSE (Data Science)", category: "Engineering & Tech" },
  { value: "B.Tech CSE (Cyber Security)", label: "B.Tech CSE (Cyber Security)", category: "Engineering & Tech" },
  { value: "B.Tech IT", label: "B.Tech Information Technology", category: "Engineering & Tech" },
  { value: "B.Tech ECE", label: "B.Tech Electronics & Comm. Engg.", category: "Engineering & Tech" },
  { value: "B.Tech EEE", label: "B.Tech Electrical & Electronics Engg.", category: "Engineering & Tech" },
  { value: "B.Tech EE", label: "B.Tech Electrical Engg.", category: "Engineering & Tech" },
  { value: "B.Tech ME", label: "B.Tech Mechanical Engg.", category: "Engineering & Tech" },
  { value: "B.Tech CE", label: "B.Tech Civil Engg.", category: "Engineering & Tech" },
  { value: "B.Tech CHE", label: "B.Tech Chemical Engg.", category: "Engineering & Tech" },
  { value: "B.Tech BT", label: "B.Tech Biotechnology", category: "Engineering & Tech" },
  { value: "B.Tech Aerospace", label: "B.Tech Aerospace Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Automobile", label: "B.Tech Automobile Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Biomedical", label: "B.Tech Biomedical Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Instrumentation", label: "B.Tech Electronics & Instrumentation", category: "Engineering & Tech" },
  { value: "B.Tech Mechatronics", label: "B.Tech Mechatronics & Robotics", category: "Engineering & Tech" },
  { value: "B.Tech Metallurgy", label: "B.Tech Metallurgical & Materials Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Mining", label: "B.Tech Mining Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Petroleum", label: "B.Tech Petroleum Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Production", label: "B.Tech Industrial & Production Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Food Tech", label: "B.Tech Food Technology", category: "Engineering & Tech" },
  { value: "B.Tech Agricultural", label: "B.Tech Agricultural Engg.", category: "Engineering & Tech" },
  { value: "B.Tech Textile", label: "B.Tech Textile Technology", category: "Engineering & Tech" },
  { value: "B.Tech Marine", label: "B.Tech Marine Engg.", category: "Engineering & Tech" },
  { value: "B.E. / B.Tech", label: "B.E. / B.Tech (Other Branch)", category: "Engineering & Tech" },
  { value: "M.Tech", label: "M.Tech / M.E. (Postgraduate Engg.)", category: "Engineering & Tech" },
  { value: "Polytechnic Diploma", label: "Diploma in Engineering (Polytechnic)", category: "Engineering & Tech" },

  // Computer Applications & IT
  { value: "BCA", label: "BCA (Bachelor of Computer Applications)", category: "Computer & IT" },
  { value: "MCA", label: "MCA (Master of Computer Applications)", category: "Computer & IT" },
  { value: "B.Sc CS", label: "B.Sc Computer Science", category: "Computer & IT" },
  { value: "B.Sc IT", label: "B.Sc Information Technology", category: "Computer & IT" },
  { value: "B.Sc Data Science", label: "B.Sc Data Science & AI", category: "Computer & IT" },
  { value: "M.Sc CS", label: "M.Sc Computer Science", category: "Computer & IT" },
  { value: "M.Sc IT", label: "M.Sc Information Technology", category: "Computer & IT" },
  { value: "PGDCA", label: "PGDCA (Post Graduate Diploma in CA)", category: "Computer & IT" },

  // Management, Commerce & Finance
  { value: "BBA", label: "BBA (Bachelor of Business Admin.)", category: "Management & Commerce" },
  { value: "BBA Finance", label: "BBA Finance & Accounting", category: "Management & Commerce" },
  { value: "BBA Marketing", label: "BBA Marketing / Digital", category: "Management & Commerce" },
  { value: "BBM / BMS", label: "BBM / BMS (Management Studies)", category: "Management & Commerce" },
  { value: "MBA", label: "MBA (Master of Business Admin.)", category: "Management & Commerce" },
  { value: "PGDM", label: "PGDM (Post Graduate Diploma in Mgmt.)", category: "Management & Commerce" },
  { value: "B.Com", label: "B.Com (Bachelor of Commerce)", category: "Management & Commerce" },
  { value: "B.Com (Hons)", label: "B.Com (Honours)", category: "Management & Commerce" },
  { value: "M.Com", label: "M.Com (Master of Commerce)", category: "Management & Commerce" },
  { value: "BHM", label: "BHM (Hotel & Hospitality Mgmt.)", category: "Management & Commerce" },
  { value: "CA / CS / CMA", label: "CA / CS / CMA Coaching & Articleship", category: "Management & Commerce" },

  // Medical, Dental, Pharmacy & Allied Health
  { value: "MBBS", label: "MBBS (Medicine & Surgery)", category: "Medical & Health" },
  { value: "BDS", label: "BDS (Dental Surgery)", category: "Medical & Health" },
  { value: "BAMS", label: "BAMS (Ayurveda)", category: "Medical & Health" },
  { value: "BHMS", label: "BHMS (Homeopathy)", category: "Medical & Health" },
  { value: "BUMS", label: "BUMS (Unani Medicine)", category: "Medical & Health" },
  { value: "B.Pharm", label: "B.Pharm (Bachelor of Pharmacy)", category: "Medical & Health" },
  { value: "M.Pharm", label: "M.Pharm (Master of Pharmacy)", category: "Medical & Health" },
  { value: "D.Pharm", label: "D.Pharm (Diploma in Pharmacy)", category: "Medical & Health" },
  { value: "Pharm.D", label: "Pharm.D (Doctor of Pharmacy)", category: "Medical & Health" },
  { value: "B.Sc Nursing", label: "B.Sc Nursing", category: "Medical & Health" },
  { value: "GNM / ANM", label: "GNM / ANM Nursing", category: "Medical & Health" },
  { value: "BPT", label: "BPT (Bachelor of Physiotherapy)", category: "Medical & Health" },
  { value: "MPT", label: "MPT (Master of Physiotherapy)", category: "Medical & Health" },
  { value: "BMLT", label: "BMLT (Medical Lab Technology)", category: "Medical & Health" },
  { value: "B.Optom", label: "B.Optom (Optometry)", category: "Medical & Health" },
  { value: "B.Sc Radiology", label: "B.Sc Radiology & Imaging Tech", category: "Medical & Health" },
  { value: "MD / MS", label: "MD / MS (Medical Postgraduate)", category: "Medical & Health" },

  // Science (B.Sc / M.Sc)
  { value: "B.Sc (General)", label: "B.Sc (General / PCM / PCB)", category: "Science" },
  { value: "B.Sc Physics", label: "B.Sc Physics (Hons)", category: "Science" },
  { value: "B.Sc Chemistry", label: "B.Sc Chemistry (Hons)", category: "Science" },
  { value: "B.Sc Mathematics", label: "B.Sc Mathematics (Hons)", category: "Science" },
  { value: "B.Sc Statistics", label: "B.Sc Statistics", category: "Science" },
  { value: "B.Sc Biotechnology", label: "B.Sc Biotechnology", category: "Science" },
  { value: "B.Sc Microbiology", label: "B.Sc Microbiology", category: "Science" },
  { value: "B.Sc Biochemistry", label: "B.Sc Biochemistry", category: "Science" },
  { value: "B.Sc Zoology", label: "B.Sc Zoology", category: "Science" },
  { value: "B.Sc Botany", label: "B.Sc Botany", category: "Science" },
  { value: "B.Sc Agriculture", label: "B.Sc Agriculture", category: "Science" },
  { value: "B.Sc Forensic", label: "B.Sc Forensic Science", category: "Science" },
  { value: "B.Sc Nutrition", label: "B.Sc Nutrition & Dietetics", category: "Science" },
  { value: "M.Sc Physics", label: "M.Sc Physics", category: "Science" },
  { value: "M.Sc Chemistry", label: "M.Sc Chemistry", category: "Science" },
  { value: "M.Sc Mathematics", label: "M.Sc Mathematics", category: "Science" },
  { value: "M.Sc Life Sciences", label: "M.Sc Biotech / Micro / Life Sci", category: "Science" },

  // Arts, Humanities & Media
  { value: "BA (General)", label: "BA (General / Programme)", category: "Arts & Humanities" },
  { value: "BA English", label: "BA English (Hons)", category: "Arts & Humanities" },
  { value: "BA Economics", label: "BA Economics (Hons)", category: "Arts & Humanities" },
  { value: "BA Psychology", label: "BA Psychology (Hons)", category: "Arts & Humanities" },
  { value: "BA Political Science", label: "BA Political Science (Hons)", category: "Arts & Humanities" },
  { value: "BA History", label: "BA History (Hons)", category: "Arts & Humanities" },
  { value: "BA Sociology", label: "BA Sociology (Hons)", category: "Arts & Humanities" },
  { value: "BA Geography", label: "BA Geography (Hons)", category: "Arts & Humanities" },
  { value: "BA Hindi", label: "BA Hindi (Hons)", category: "Arts & Humanities" },
  { value: "BA Philosophy", label: "BA Philosophy", category: "Arts & Humanities" },
  { value: "BJMC", label: "BA Journalism & Mass Comm. (BJMC)", category: "Arts & Humanities" },
  { value: "BSW", label: "BSW (Bachelor of Social Work)", category: "Arts & Humanities" },
  { value: "MA", label: "MA (Master of Arts)", category: "Arts & Humanities" },
  { value: "MJMC / MSW", label: "MJMC / MSW (Postgraduate)", category: "Arts & Humanities" },

  // Law
  { value: "BA LLB", label: "BA LL.B (5-Year Integrated)", category: "Law" },
  { value: "BBA LLB", label: "BBA LL.B (5-Year Integrated)", category: "Law" },
  { value: "B.Com LLB", label: "B.Com LL.B (5-Year Integrated)", category: "Law" },
  { value: "B.Sc LLB", label: "B.Sc LL.B (5-Year Integrated)", category: "Law" },
  { value: "LLB", label: "LL.B (3-Year Law)", category: "Law" },
  { value: "LLM", label: "LL.M (Master of Laws)", category: "Law" },

  // Architecture, Design & Fine Arts
  { value: "B.Arch", label: "B.Arch (Architecture)", category: "Design & Architecture" },
  { value: "M.Arch", label: "M.Arch (Master of Architecture)", category: "Design & Architecture" },
  { value: "B.Plan", label: "B.Plan (Urban & Regional Planning)", category: "Design & Architecture" },
  { value: "B.Des", label: "B.Des (Fashion / Product / UI-UX)", category: "Design & Architecture" },
  { value: "M.Des", label: "M.Des (Master of Design)", category: "Design & Architecture" },
  { value: "BFA / MFA", label: "BFA / MFA (Fine Arts & Performing)", category: "Design & Architecture" },

  // Education & Research
  { value: "B.Ed", label: "B.Ed (Bachelor of Education)", category: "Education & Research" },
  { value: "M.Ed", label: "M.Ed (Master of Education)", category: "Education & Research" },
  { value: "D.El.Ed", label: "D.El.Ed / BTC (Elementary Ed.)", category: "Education & Research" },
  { value: "B.P.Ed", label: "B.P.Ed (Physical Education)", category: "Education & Research" },
  { value: "B.Lib / M.Lib", label: "B.Lib / M.Lib (Library Science)", category: "Education & Research" },
  { value: "Ph.D", label: "Ph.D / Doctoral Research", category: "Education & Research" },
];

export const GENERAL_BRANCHES = GENERAL_PROGRAM_OPTIONS.map((p) => p.value);

export const GENERAL_TERM_OPTIONS = [
  { value: "Sem 1", label: "Semester 1", category: "Semester" },
  { value: "Sem 2", label: "Semester 2", category: "Semester" },
  { value: "Sem 3", label: "Semester 3", category: "Semester" },
  { value: "Sem 4", label: "Semester 4", category: "Semester" },
  { value: "Sem 5", label: "Semester 5", category: "Semester" },
  { value: "Sem 6", label: "Semester 6", category: "Semester" },
  { value: "Sem 7", label: "Semester 7", category: "Semester" },
  { value: "Sem 8", label: "Semester 8", category: "Semester" },
  { value: "Sem 9", label: "Semester 9 (5-Yr Integrated)", category: "Semester" },
  { value: "Sem 10", label: "Semester 10 (5-Yr Integrated)", category: "Semester" },
  { value: "Sem 11", label: "Semester 11", category: "Semester" },
  { value: "Sem 12", label: "Semester 12", category: "Semester" },
  { value: "Year 1", label: "1st Year (Annual)", category: "Annual Year" },
  { value: "Year 2", label: "2nd Year (Annual)", category: "Annual Year" },
  { value: "Year 3", label: "3rd Year (Annual)", category: "Annual Year" },
  { value: "Year 4", label: "4th Year (Annual)", category: "Annual Year" },
  { value: "Year 5", label: "5th Year (Annual / MBBS)", category: "Annual Year" },
  { value: "Year 6", label: "6th Year (Internship)", category: "Annual Year" },
  { value: "Trimester 1", label: "Trimester 1 (MBA / PGDM)", category: "Trimester" },
  { value: "Trimester 2", label: "Trimester 2 (MBA / PGDM)", category: "Trimester" },
  { value: "Trimester 3", label: "Trimester 3 (MBA / PGDM)", category: "Trimester" },
  { value: "Trimester 4", label: "Trimester 4 (MBA / PGDM)", category: "Trimester" },
  { value: "Trimester 5", label: "Trimester 5 (MBA / PGDM)", category: "Trimester" },
  { value: "Trimester 6", label: "Trimester 6 (MBA / PGDM)", category: "Trimester" },
];

export const GENERAL_SEMESTERS = GENERAL_TERM_OPTIONS.map((t) => t.value);

export const GENERAL_SECTION_OPTIONS = [
  ...["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"].map(
    (s) => ({ value: s, label: `Section ${s}`, category: "Section" })
  ),
  ...["Batch 1", "Batch 2", "Batch 3", "Batch 4", "Batch 5", "Batch 6"].map((b) => ({
    value: b,
    label: b,
    category: "Batch",
  })),
  ...["G1", "G2", "G3", "G4", "G5", "G6"].map((g) => ({
    value: g,
    label: `Group ${g}`,
    category: "Group",
  })),
  { value: "Morning", label: "Morning Shift", category: "Shift" },
  { value: "Evening", label: "Evening Shift", category: "Shift" },
  { value: "None", label: "No Section / Single Batch", category: "General" },
];

export const GENERAL_SECTIONS = GENERAL_SECTION_OPTIONS.map((s) => s.value);

// Curated popular colleges & universities for quick lookup (students can also type their own if not listed).
export const POPULAR_COLLEGES = [
  "IIT Bombay",
  "IIT Delhi",
  "IIT Madras",
  "IIT Kanpur",
  "IIT Kharagpur",
  "IIT Roorkee",
  "IIT Guwahati",
  "IIT Hyderabad",
  "IIT BHU Varanasi",
  "IIT ISM Dhanbad",
  "NIT Trichy",
  "NIT Surathkal",
  "NIT Warangal",
  "NIT Rourkela",
  "NIT Jamshedpur",
  "NIT Calicut",
  "NIT Allahabad (MNNIT)",
  "NIT Jaipur (MNIT)",
  "NIT Kurukshetra",
  "NIT Durgapur",
  "NIT Patna",
  "NIT Silchar",
  "IIIT Hyderabad",
  "IIIT Allahabad",
  "IIIT Bangalore",
  "IIIT Delhi",
  "DTU (Delhi Technological University)",
  "NSUT (Netaji Subhas University of Technology)",
  "Jadavpur University, Kolkata",
  "Anna University, Chennai",
  "Delhi University (DU)",
  "Banaras Hindu University (BHU)",
  "Aligarh Muslim University (AMU)",
  "Jamia Millia Islamia, New Delhi",
  "Jawaharlal Nehru University (JNU)",
  "Mumbai University",
  "Savitribai Phule Pune University (SPPU)",
  "Calcutta University",
  "Osmania University, Hyderabad",
  "Panjab University, Chandigarh",
  "Ranchi University",
  "AIIMS New Delhi",
  "CMC Vellore",
  "KGMU Lucknow",
  "Manipal Academy of Higher Education (MAHE)",
  "BITS Pilani",
  "BITS Goa",
  "BITS Hyderabad",
  "VIT Vellore",
  "VIT Chennai",
  "SRM Institute of Science and Technology (KTR)",
  "KIIT University, Bhubaneswar",
  "SOA (Siksha 'O' Anusandhan), Bhubaneswar",
  "Amity University, Noida",
  "Lovely Professional University (LPU)",
  "Chandigarh University",
  "Thapar Institute (TIET), Patiala",
  "PSG College of Technology, Coimbatore",
  "RV College of Engineering, Bengaluru",
  "BMS College of Engineering, Bengaluru",
  "MS Ramaiah Institute of Technology, Bengaluru",
  "COEP Technological University, Pune",
  "VJTI Mumbai",
  "ICT Mumbai",
  "Symbiosis International University, Pune",
  "Christ University, Bengaluru",
  "NMIMS Mumbai",
  "Xavier's College (St. Xavier's), Mumbai",
  "St. Xavier's College, Ranchi",
  "St. Xavier's College, Kolkata",
  "Gossner College, Ranchi",
  "Marwari College, Ranchi",
  "NLSIU Bengaluru",
  "NALSAR Hyderabad",
  "NLU Delhi",
  "SPA Delhi",
  "NIFT Delhi",
  "IIM Ahmedabad",
  "IIM Bangalore",
  "IIM Calcutta",
  "XLRI Jamshedpur",
  "UPES Dehradun",
  "Graphic Era University, Dehradun",
  "Sharda University, Greater Noida",
  "Galgotias University, Greater Noida",
  "SRCC (Shri Ram College of Commerce), DU",
  "Hindu College, DU",
  "Hansraj College, DU",
  "Miranda House, DU",
  "Loyola College, Chennai",
  "Presidency University, Kolkata",
  "Fergusson College, Pune",
];

export const academicYearOptions = () => {
  const y = new Date().getFullYear();
  return [y - 1, y, y + 1].map((s) => `${s}-${String(s + 1).slice(-2)}`);
};

// Match a loose value ("cse ") to an option ("CSE"); "" if nothing matches.
export const pickOption = (options, value) => {
  const v = String(value || "").trim().toLowerCase();
  return options.find((o) => o.toLowerCase() === v) || "";
};

// Keep a stored value selectable even if it isn't in the standard list.
export const withCurrent = (options, current) => {
  const c = String(current || "").trim();
  return c && !options.includes(c) ? [c, ...options] : options;
};
