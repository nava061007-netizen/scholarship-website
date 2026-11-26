const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword } = require('./security');

function addDaysIso(daysFromNow) {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Rich, diverse, professor-curated scholarship catalog with plain-English
 * explanations, effort estimates, document checklists, and professor tips.
 */
function createSeedScholarships() {
  return [
    {
      id: 'sch-firstgen-bridge',
      title: 'First-Generation Scholars Bridge Grant',
      provider: 'National Student Opportunity Fund',
      amount: 5000,
      amountLabel: '$5,000',
      renewable: true,
      deadline: addDaysIso(4),
      category: 'First-Gen & Need',
      degreeLevels: ['Undergraduate', 'Community College'],
      fields: ['Any Major'],
      minGpa: 2.5,
      essayRequired: true,
      essaySummary: '1 short personal story (300 words)',
      estimatedMinutes: 45,
      effortLevel: 'Moderate',
      summaryPlain:
        'Made specifically for students who are the first in their family to attend college. Grades matter far less than your story and determination.',
      eligibilityPlain: [
        'First in your immediate family to earn a college degree',
        'Enrolled or accepted at an accredited college or community college',
        'Minimum GPA of 2.5 (B-/C+ average)',
      ],
      checklistTemplate: [
        'Verify your student identity (.edu email or ID)',
        'Upload unofficial school transcript (PDF or screenshot)',
        'Write 300-word story: "What motivates your education?"',
        'Review & click Submit on partner portal',
      ],
      professorTip:
        'Do not overthink fancy vocabulary. Selection committees love honest, specific stories about a challenge you overcame or a person who inspired you.',
      jargonNotes: [
        {
          term: 'Unofficial Transcript',
          plain: 'A free PDF screenshot or download of your grades from your student portal—you do NOT need to pay for a sealed official copy.',
        },
        {
          term: 'Renewable Grant',
          plain: 'If you keep a 2.5 GPA, you can receive this $5,000 again next year without starting from scratch.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/firstgen-bridge',
      tags: ['First-Gen Friendly', 'Renewable', 'Due Soon'],
    },
    {
      id: 'sch-quick-micro',
      title: 'BrightStart No-Essay Monthly Micro-Scholarship',
      provider: 'Campus Forward Foundation',
      amount: 1500,
      amountLabel: '$1,500',
      renewable: false,
      deadline: addDaysIso(6),
      category: 'Quick Apply',
      degreeLevels: ['High School Senior', 'Undergraduate', 'Community College', 'Graduate'],
      fields: ['Any Major'],
      minGpa: 0,
      essayRequired: false,
      essaySummary: 'No essay required!',
      estimatedMinutes: 10,
      effortLevel: 'Quick (10 mins)',
      summaryPlain:
        'A fast, beginner-friendly scholarship with zero essays and no minimum GPA. Great for textbooks, laptop repairs, or lab fees.',
      eligibilityPlain: [
        'Currently enrolled or planning to enroll within 12 months',
        'Verified student identity required to prevent bots',
        'Open to all majors and all GPA levels',
      ],
      checklistTemplate: [
        'Complete Student Identity Verification in ScholarCompass',
        'Confirm current school name and graduation year',
        'Submit 1-page application form',
      ],
      professorTip:
        'Apply to 2-3 low-effort scholarships like this every month while working on bigger essays. Consistency builds real momentum!',
      jargonNotes: [
        {
          term: 'Micro-Scholarship',
          plain: 'A smaller award ($500-$2,000) with a much shorter application and fewer competitors.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/brightstart-micro',
      tags: ['No Essay', 'Any GPA', 'Due Soon'],
    },
    {
      id: 'sch-community-care',
      title: 'Civic Heart & Community Care Fellowship',
      provider: 'Civic Engagement Alliance',
      amount: 4000,
      amountLabel: '$4,000',
      renewable: false,
      deadline: addDaysIso(12),
      category: 'Community & Leadership',
      degreeLevels: ['Undergraduate', 'Community College', 'Graduate'],
      fields: ['Any Major', 'Healthcare & Nursing', 'Education', 'Social Sciences'],
      minGpa: 2.7,
      essayRequired: true,
      essaySummary: '2 short questions (200 words each)',
      estimatedMinutes: 40,
      effortLevel: 'Moderate',
      summaryPlain:
        'Rewards students who care for family members, volunteer locally, tutor peers, or organize neighborhood projects—even unpaid family care counts!',
      eligibilityPlain: [
        'At least 20 hours of community, campus, or family caregiving service',
        '2.7+ GPA',
        'Open to part-time and full-time students',
      ],
      checklistTemplate: [
        'List 1 community or caregiving activity you took part in',
        'Ask 1 teacher, supervisor, or community leader for a brief contact email',
        'Answer two 200-word reflection questions',
      ],
      professorTip:
        'Many non-technical or working students forget that taking care of younger siblings or translating for parents IS leadership. Mention it proudly!',
      jargonNotes: [
        {
          term: 'Part-Time Eligible',
          plain: 'You do not need a full 12-15 credit schedule; taking 6+ credits still qualifies you.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/civic-heart',
      tags: ['Part-Time OK', 'Community', 'Caregivers Welcome'],
    },
    {
      id: 'sch-stem-explorer',
      title: 'Future Builders STEM & Digital Equity Award',
      provider: 'Open Horizons Tech Council',
      amount: 7500,
      amountLabel: '$7,500',
      renewable: true,
      deadline: addDaysIso(19),
      category: 'STEM & Tech',
      degreeLevels: ['Undergraduate', 'Graduate'],
      fields: ['STEM & Tech', 'Engineering', 'Data & AI'],
      minGpa: 3.0,
      essayRequired: true,
      essaySummary: '1 project or curiosity prompt (400 words)',
      estimatedMinutes: 60,
      effortLevel: 'Detailed',
      summaryPlain:
        'Supports students studying science, math, engineering, or computing—especially those from underrepresented or non-traditional backgrounds.',
      eligibilityPlain: [
        'Declared or intended major in a STEM field',
        '3.0+ GPA',
        'No prior coding contest wins required—curiosity counts',
      ],
      checklistTemplate: [
        'Upload current transcript',
        'Describe a problem in your community you want science/tech to solve',
        '1 recommendation letter from a professor or mentor',
      ],
      professorTip:
        'You do not need fancy tech buzzwords. Explain the real-world problem clearly—judges remember clarity more than jargon.',
      jargonNotes: [
        {
          term: 'Letter of Recommendation',
          plain: 'A short 1-page note from a teacher or boss saying why they believe in you. Give them at least 10 days notice!',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/future-builders-stem',
      tags: ['STEM', 'Renewable', 'High Value'],
    },
    {
      id: 'sch-arts-story',
      title: 'Voices & Canvas Creative Arts Scholarship',
      provider: 'Meridian Arts Guild',
      amount: 3500,
      amountLabel: '$3,500',
      renewable: false,
      deadline: addDaysIso(25),
      category: 'Arts & Humanities',
      degreeLevels: ['High School Senior', 'Undergraduate', 'Community College'],
      fields: ['Arts & Humanities', 'Design & Media', 'Any Major'],
      minGpa: 2.0,
      essayRequired: false,
      essaySummary: 'Submit 1 creative sample + 150-word note',
      estimatedMinutes: 35,
      effortLevel: 'Moderate',
      summaryPlain:
        'For writers, musicians, illustrators, filmmakers, and humanities students. Submit a piece you already created for class or on your own!',
      eligibilityPlain: [
        'Submit 1 creative work (poem, photo, drawing, audio clip, or short story)',
        '2.0+ GPA',
        'Open to non-art majors who create in their free time',
      ],
      checklistTemplate: [
        'Pick 1 favorite creative piece you already made',
        'Write a 150-word artist note on what inspired it',
        'Verify student enrollment',
      ],
      professorTip:
        'Reusing an existing class project saves hours! Just add a clear, warm 5-sentence note explaining your creative process.',
      jargonNotes: [
        {
          term: 'Portfolio Sample',
          plain: 'Just 1 example of your work—a single PDF, JPG, or link is completely enough here.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/voices-canvas',
      tags: ['Arts & Humanities', 'Creative', 'Low GPA Minimum'],
    },
    {
      id: 'sch-nursing-health',
      title: 'Compassionate Care Nursing & Allied Health Grant',
      provider: 'Regional Health Partners',
      amount: 6000,
      amountLabel: '$6,000',
      renewable: true,
      deadline: addDaysIso(9),
      category: 'Healthcare & Nursing',
      degreeLevels: ['Undergraduate', 'Community College', 'Graduate'],
      fields: ['Healthcare & Nursing'],
      minGpa: 2.8,
      essayRequired: true,
      essaySummary: '1 reflection on patient care (350 words)',
      estimatedMinutes: 50,
      effortLevel: 'Moderate',
      summaryPlain:
        'Helps future nurses, medical assistants, therapists, and public health students pay for tuition, scrubs, and licensing exam fees.',
      eligibilityPlain: [
        'Enrolled in nursing, pre-med, allied health, or public health',
        'Minimum 2.8 GPA',
        'Covers tuition AND exam/certification fees',
      ],
      checklistTemplate: [
        'Verify enrollment in a health-related program',
        'Upload unofficial transcript',
        'Write 350 words on why compassionate healthcare matters to you',
      ],
      professorTip:
        'Mentioning specific hands-on experiences—like shadowing a clinic or helping an elderly relative—makes your essay immediately stand out.',
      jargonNotes: [
        {
          term: 'Allied Health',
          plain: 'Health careers alongside doctors/nurses, such as physical therapy, pharmacy tech, lab science, or nutrition.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/compassionate-care',
      tags: ['Healthcare', 'Covers Exam Fees', 'Due Soon'],
    },
    {
      id: 'sch-global-welcome',
      title: 'Global Horizons International & Transfer Student Award',
      provider: 'Crossroads Education Trust',
      amount: 5500,
      amountLabel: '$5,500',
      renewable: false,
      deadline: addDaysIso(34),
      category: 'International & Transfer',
      degreeLevels: ['Undergraduate', 'Graduate', 'Community College'],
      fields: ['Any Major'],
      minGpa: 3.0,
      essayRequired: true,
      essaySummary: '1 cultural perspective essay (350 words)',
      estimatedMinutes: 45,
      effortLevel: 'Moderate',
      summaryPlain:
        'Specifically welcomes international students, DACA/undocumented students, and community college transfers who are often excluded from federal aid.',
      eligibilityPlain: [
        'International, visa-holding, or community college transfer student',
        'No citizenship requirement',
        '3.0+ GPA',
      ],
      checklistTemplate: [
        'Verify student identity with campus email or student ID',
        'Upload unofficial academic record',
        'Write 350 words on navigating a new educational environment',
      ],
      professorTip:
        'Most scholarships quietly require citizenship, so always check! This one explicitly does NOT—bookmark it if you are an international or transfer student.',
      jargonNotes: [
        {
          term: 'Merit & Need Hybrid',
          plain: 'The committee looks at both your grades/effort AND your financial situation together.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/global-horizons',
      tags: ['International OK', 'Transfer Friendly', 'No Citizenship Req'],
    },
    {
      id: 'sch-green-earth',
      title: 'Green Campus Sustainability & Climate Action Grant',
      provider: 'Earthward Collective',
      amount: 3000,
      amountLabel: '$3,000',
      renewable: false,
      deadline: addDaysIso(42),
      category: 'Environment & Policy',
      degreeLevels: ['High School Senior', 'Undergraduate', 'Graduate'],
      fields: ['Any Major', 'STEM & Tech', 'Business & Economics', 'Social Sciences'],
      minGpa: 2.5,
      essayRequired: true,
      essaySummary: '1 practical campus idea (250 words)',
      estimatedMinutes: 30,
      effortLevel: 'Quick (30 mins)',
      summaryPlain:
        'Open to ANY major—from business to biology to art—who pitches one practical way to make their campus or hometown greener.',
      eligibilityPlain: [
        'Any major welcome (not just environmental science!)',
        'Pitch one realistic local sustainability idea in 250 words',
        '2.5+ GPA',
      ],
      checklistTemplate: [
        'Sketch a simple 250-word idea (e.g., textbook swap, food rescue)',
        'Verify student status',
        'Submit online form',
      ],
      professorTip:
        'Small, concrete ideas beat grand speeches. A 250-word plan for a dorm move-out donation drive can easily win over vague global promises.',
      jargonNotes: [],
      applyUrl: 'https://scholarcompass.example.org/apply/green-campus',
      tags: ['Any Major', 'Short Essay', 'Sustainability'],
    },
    {
      id: 'sch-trades-craft',
      title: 'Skilled Trades & Career Certificate Launch Award',
      provider: 'Workforce Pathways Guild',
      amount: 2500,
      amountLabel: '$2,500',
      renewable: false,
      deadline: addDaysIso(15),
      category: 'Trades & Certificates',
      degreeLevels: ['Community College', 'Trade / Certificate'],
      fields: ['Trades & Applied Tech', 'Any Major'],
      minGpa: 0,
      essayRequired: false,
      essaySummary: 'No essay—short 5-sentence goal statement',
      estimatedMinutes: 15,
      effortLevel: 'Quick (15 mins)',
      summaryPlain:
        'Pays for tuition, tools, safety gear, or exam fees for welding, HVAC, culinary, IT certificates, automotive, and associate programs.',
      eligibilityPlain: [
        'Enrolled in a trade school, certificate program, or community college',
        'No essay and no minimum GPA required',
        'Funds can buy required tools and uniforms',
      ],
      checklistTemplate: [
        'Verify enrollment or acceptance letter',
        'Write 5 sentences about your career goal',
        'List any tools or exam fees you need covered',
      ],
      professorTip:
        'Trade and certificate students often miss out because sites focus only on 4-year universities. This grant goes straight toward tools and fees!',
      jargonNotes: [
        {
          term: 'Direct-to-Student Stipend',
          plain: 'Money can be sent directly for supplies/tools instead of only going to tuition.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/skilled-trades',
      tags: ['No Essay', 'Trade & Certificate', 'Covers Tools'],
    },
    {
      id: 'sch-educators-rise',
      title: 'Future Educators & Mentors Promise Scholarship',
      provider: 'Teachers for Tomorrow',
      amount: 4500,
      amountLabel: '$4,500',
      renewable: true,
      deadline: addDaysIso(28),
      category: 'Education & Teaching',
      degreeLevels: ['Undergraduate', 'Graduate'],
      fields: ['Education', 'Arts & Humanities', 'STEM & Tech'],
      minGpa: 2.8,
      essayRequired: true,
      essaySummary: '1 story about a teacher who shaped you (300 words)',
      estimatedMinutes: 40,
      effortLevel: 'Moderate',
      summaryPlain:
        'Supports aspiring K-12 teachers, school counselors, and STEM/special-education instructors.',
      eligibilityPlain: [
        'Planning a career in teaching, tutoring, or educational counseling',
        '2.8+ GPA',
        'Renewable for up to 2 academic years',
      ],
      checklistTemplate: [
        'Write 300 words about a teacher who inspired you',
        'Upload unofficial transcript',
        'Verify student identity',
      ],
      professorTip:
        'Connect the memory of your favorite teacher to the kind of classroom you hope to build for your future students.',
      jargonNotes: [],
      applyUrl: 'https://scholarcompass.example.org/apply/future-educators',
      tags: ['Teaching', 'Renewable', 'Mentorship'],
    },
    {
      id: 'sch-business-impact',
      title: 'Ethical Entrepreneurs & Local Business Award',
      provider: 'MainStreet Innovation Fund',
      amount: 4000,
      amountLabel: '$4,000',
      renewable: false,
      deadline: addDaysIso(55),
      category: 'Business & Economics',
      degreeLevels: ['Undergraduate', 'Community College', 'Graduate'],
      fields: ['Business & Economics', 'Data & AI', 'Any Major'],
      minGpa: 2.7,
      essayRequired: true,
      essaySummary: '1 short pitch (300 words)',
      estimatedMinutes: 35,
      effortLevel: 'Moderate',
      summaryPlain:
        'For students interested in small business, accounting, social impact, or launching a community-focused side hustle.',
      eligibilityPlain: [
        'Studying business, economics, or running a small student venture',
        '2.7+ GPA',
        'No revenue required—ideas at the concept stage qualify',
      ],
      checklistTemplate: [
        'Summarize your business or community idea in 300 words',
        'Upload current transcript',
        'Submit verified student profile',
      ],
      professorTip:
        'Explain who your idea helps and how it stays sustainable—simplicity and realism win business committees.',
      jargonNotes: [],
      applyUrl: 'https://scholarcompass.example.org/apply/ethical-entrepreneurs',
      tags: ['Business', 'Entrepreneurship', 'Concept Stage OK'],
    },
    {
      id: 'sch-full-tuition-fellow',
      title: 'Horizon Full-Tuition Opportunity Fellowship',
      provider: 'Horizon Philanthropic Partners',
      amount: 15000,
      amountLabel: '$15,000',
      renewable: true,
      deadline: addDaysIso(3),
      category: 'Full Tuition & High Need',
      degreeLevels: ['High School Senior', 'Undergraduate'],
      fields: ['Any Major'],
      minGpa: 3.2,
      essayRequired: true,
      essaySummary: '2 essays (400 words each) + 1 recommendation',
      estimatedMinutes: 90,
      effortLevel: 'Detailed',
      summaryPlain:
        'Our largest need-and-merit award covering up to $15,000/year in tuition and housing for determined students with high financial need.',
      eligibilityPlain: [
        'Demonstrated financial need (Pell-eligible or household income under $75k)',
        '3.2+ GPA',
        'Verified student identity & 1 teacher recommendation',
      ],
      checklistTemplate: [
        'Complete Student Identity Verification',
        'Request 1 recommendation letter (send link early!)',
        'Write Essay 1: Academic Goals (400 words)',
        'Write Essay 2: Community Resilience (400 words)',
        'Upload financial aid summary or family income confirmation',
      ],
      professorTip:
        'Start the recommendation request TODAY because teachers get busy! You can draft your two essays over the next two evenings.',
      jargonNotes: [
        {
          term: 'Pell-Eligible',
          plain: 'Qualifying for the main federal grant for low-to-moderate income undergraduate students (based on FAFSA).',
        },
        {
          term: 'Cost of Attendance (COA)',
          plain: 'The total yearly price of school: tuition + books + housing + food + transportation.',
        },
      ],
      applyUrl: 'https://scholarcompass.example.org/apply/horizon-fellowship',
      tags: ['High Value', 'Renewable', 'Due Soon'],
    },
  ];
}

function createInitialDb() {
  const demoUserId = 'usr-demo-maya';
  const nowIso = new Date().toISOString();

  return {
    users: [
      {
        id: demoUserId,
        name: 'Maya Lin',
        email: 'maya.lin@stateuniversity.edu',
        passwordHash: hashPassword('ScholarDemo2026!'),
        school: 'State University',
        studentIdNumber: 'STU-2026-8841',
        profile: {
          degreeLevel: 'Undergraduate',
          fieldOfStudy: 'Any Major',
          gpa: 3.4,
          firstGen: true,
          financialNeed: true,
          international: false,
          preferredFontSize: 'normal',
        },
        verification: {
          emailVerified: true,
          verifiedEmail: 'maya.lin@stateuniversity.edu',
          idCardVerified: true,
          idFileName: 'maya_student_id_2026.png',
          idDocHash: '9A4F2C81E7B03412',
          verifiedAt: nowIso,
          trustLevel: 'Verified Student',
        },
        securityLog: [
          {
            id: 'log-1',
            timestamp: nowIso,
            event: 'Student ID card verified (Hash: 9A4F2C81E7B03412)',
            status: 'Verified',
          },
          {
            id: 'log-2',
            timestamp: nowIso,
            event: 'Academic email maya.lin@stateuniversity.edu confirmed via 6-digit OTP',
            status: 'Verified',
          },
        ],
        createdAt: nowIso,
      },
    ],
    scholarships: createSeedScholarships(),
    applications: [
      {
        id: 'app-demo-1',
        userId: demoUserId,
        scholarshipId: 'sch-firstgen-bridge',
        status: 'In Progress',
        notes: 'Finished rough draft of my 300-word story. Need to export PDF transcript tonight.',
        reminderDays: [7, 3, 1],
        checklist: [
          { id: 'chk-1', label: 'Verify your student identity (.edu email or ID)', done: true },
          { id: 'chk-2', label: 'Upload unofficial school transcript (PDF or screenshot)', done: true },
          { id: 'chk-3', label: 'Write 300-word story: "What motivates your education?"', done: false },
          { id: 'chk-4', label: 'Review & click Submit on partner portal', done: false },
        ],
        updatedAt: nowIso,
      },
      {
        id: 'app-demo-2',
        userId: demoUserId,
        scholarshipId: 'sch-quick-micro',
        status: 'Submitted',
        notes: 'Submitted in 8 minutes! Confirmation #BF-4012.',
        reminderDays: [3, 1],
        checklist: [
          { id: 'chk-1', label: 'Complete Student Identity Verification in ScholarCompass', done: true },
          { id: 'chk-2', label: 'Confirm current school name and graduation year', done: true },
          { id: 'chk-3', label: 'Submit 1-page application form', done: true },
        ],
        updatedAt: nowIso,
      },
      {
        id: 'app-demo-3',
        userId: demoUserId,
        scholarshipId: 'sch-community-care',
        status: 'Saved',
        notes: 'Ask Prof. Rivera or clinic coordinator for contact email.',
        reminderDays: [7, 3],
        checklist: [
          { id: 'chk-1', label: 'List 1 community or caregiving activity you took part in', done: false },
          { id: 'chk-2', label: 'Ask 1 teacher, supervisor, or community leader for a brief contact email', done: false },
          { id: 'chk-3', label: 'Answer two 200-word reflection questions', done: false },
        ],
        updatedAt: nowIso,
      },
    ],
    pendingOtps: {},
    inboxMessages: {},
  };
}

class JsonStore {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.data = this._loadOrSeed();
  }

  _loadOrSeed() {
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(this.dbPath)) {
      try {
        const raw = fs.readFileSync(this.dbPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.scholarships)) {
          return parsed;
        }
      } catch {
        // Fall through to re-seed if file is corrupted
      }
    }
    const seeded = createInitialDb();
    this._save(seeded);
    return seeded;
  }

  _save(data = this.data) {
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dbPath);
  }

  save() {
    this._save();
  }

  createId(prefix) {
    return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
  }

  getUserById(id) {
    return this.data.users.find((u) => u.id === id) || null;
  }

  getUserByEmail(email) {
    const target = String(email || '').trim().toLowerCase();
    return this.data.users.find((u) => u.email.toLowerCase() === target) || null;
  }

  getPublicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      school: user.school,
      studentIdNumber: user.studentIdNumber,
      profile: user.profile,
      verification: user.verification,
      securityLog: user.securityLog.slice(0, 12),
      createdAt: user.createdAt,
    };
  }
}

module.exports = {
  JsonStore,
  createInitialDb,
  createSeedScholarships,
};
