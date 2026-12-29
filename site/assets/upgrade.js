/* Brings content published from /dashboard up to date with newer versions of the site.
   Each step only fills in something new or replaces the exact old wording, so your own edits are kept.
   Used by the public pages (render.js) and by the dashboard, so the next publish saves the result. */
(() => {
  const OLD_STATUS = 'Full Stack Developer · Karnataka, India';
  const OLD_CTA = 'Have an idea?';
  const OLD_LEAD = 'Have a project in mind, need a website built, or just want to say hi? My inbox is always open and I usually reply within a day.';
  const NEW = {
    status: 'Open to job opportunities · Karnataka, India',
    cta: 'Have a role or project in mind?',
    lead: "Have a role or project in mind? I'm open to full-time jobs, internships and freelance work. Need a website built, or just want to say hi? My inbox is always open and I usually reply within a day.",
  };
  const DB_WORDS = /sql|mysql|postgres|oracle|mongo|redis|sqlite|database|firebase/i;

  const CERTS = {
    certEyebrow: 'Certificates',
    certTitle: 'Proof *of* the work.',
    certLead: 'Internship letters and course certificates, each one verifiable with its issuer. Tap a certificate to view it.',
    certificates: [
      { title: 'Full Stack Developer Internship', issuer: 'Windflex Creative Pvt. Ltd.', date: 'Nov 2025 – Mar 2026', kind: 'Internship', verifiable: true,
        logo: 'assets/certs/logos/windflex.jpg', image: 'assets/certs/windflex-internship.jpg',
        text: 'Certified for successfully completing an internship as a Full Stack Developer Intern at Windflex Creative, working on live client website projects with the web team. The company commended my sense of responsibility, dedication, sound technical understanding, problem-solving and ability to collaborate within the team.',
        details: ['Role: Full Stack Developer Intern', 'Period: 3 Nov 2025 – 3 Mar 2026', 'Issued: 5 Apr 2026', 'Reference no.: WFC/2026/TECH/INT/135', 'Signed by: Nithish Raju, Director & CEO'] },
      { title: 'Technology & Innovation Internship', issuer: 'Barleria Consulting Services Pvt. Ltd.', date: 'Sep 2025 – Apr 2026', kind: 'Internship', verifiable: true,
        logo: 'assets/certs/logos/barleria.jpg', image: 'assets/certs/barleria-internship.jpg',
        text: 'Completed an internship in the Technology and Innovation Department at Barleria Consulting, taking an active part in team projects and contributing to the development of the **EdTech University Management** project. Recognised for strong technical skills, a proactive learning attitude and excellent problem-solving.',
        details: ['Department: Technology & Innovation', 'Period: 1 Sep 2025 – 30 Apr 2026', 'Project: EdTech University Management', 'Reference no.: BCS/2026/TECH/INT/101', 'Signed by: Shruthi B.R., Co-Founder & Director'] },
      { title: 'Python for Beginners: Mastering the Essentials', issuer: 'Scaler Topics', date: '15 Sep 2026', kind: 'Course', verifiable: true,
        logo: 'assets/certs/logos/scaler.jpg', image: 'assets/certs/scaler-python.jpg',
        text: 'Awarded a Certificate of Excellence by Scaler for completing the "Python Course for Beginners With Certification: Mastering the Essentials", covering Python fundamentals from syntax and data types to control flow, functions and problem-solving through hands-on coding challenges.',
        details: ['Course: Python Course for Beginners: Mastering the Essentials', 'Covered: 121 video tutorials · 16 modules · 10 challenges', 'Awarded: 15 Sep 2026', 'Signed by: Anshuman Singh, Co-founder, Scaler'] },
      { title: 'R Programming Training', issuer: 'Spoken Tutorial Project, IIT Bombay', date: 'Oct 2024', kind: 'Training', verifiable: true,
        logo: 'assets/certs/logos/iitb-spoken-tutorial.jpg', image: 'assets/certs/iitb-r-participant.jpg', imageLabel: 'Certificate of Participation',
        slides: [{ src: 'assets/certs/iitb-r-programming.jpg', label: 'Test certificate · 80%' }],
        text: 'Took part in a two-week Student Training Programme on R, organised by the Faculty of Engineering, Management and Technology with course material from the Spoken Tutorial Project, IIT Bombay. I then passed the remotely conducted R test under an honour invigilation system, scoring **80%** for 2 credits.',
        details: ['Training: Student Training Programme on R', 'Period: 7 Oct – 21 Oct 2024', 'Organised by: Faculty of Engineering, Management and Technology', 'Test score: 80% · Credits: 2', 'Certificate code: 493880C9XE', 'Signed by: Prof. Kannan M Moudgalya, IIT Bombay'] },
    ],
  };
  const OLD_R_TEXT = 'Completed self-paced R training through the Spoken Tutorial project at IIT Bombay and passed the remotely conducted R test under an honour invigilation system, scoring **80%** for 2 credits.';
  // certificates saved by an earlier version (PDF downloads, no logo, one picture): bring them up to date
  function upgradeCerts(list) {
    if (!Array.isArray(list)) return;
    const R = CERTS.certificates[3];
    list.forEach(item => {
      if (item.file && /^assets\/certs\/.+\.pdf$/.test(item.file)) delete item.file;
      // R card: the participation certificate comes first, the test certificate second
      if (item.image === 'assets/certs/iitb-r-programming.jpg' && item.slides == null) {
        Object.assign(item, JSON.parse(JSON.stringify({ image: R.image, imageLabel: R.imageLabel, slides: R.slides })));
        if (item.date === '21 Oct 2024') item.date = R.date;
        if (!item.text || item.text === OLD_R_TEXT) item.text = R.text;
        if (!item.details || item.details[0] === 'Test: R (Spoken Tutorial, IIT Bombay)') item.details = R.details.slice();
      }
      const fresh = CERTS.certificates.find(x => x.image === item.image);
      if (!fresh) return;
      for (const k of ['logo', 'verifiable', 'details']) if (item[k] == null) item[k] = JSON.parse(JSON.stringify(fresh[k]));
    });
  }

  const SCHOOLING = [
    { dates: '2022', degree: '12th Grade · Pre-University', field: 'Science', school: 'Atomic Energy Central School, Kaiga', score: '', scoreLabel: '' },
    { dates: '2020', degree: '10th Grade · SSLC', field: '', school: 'Atomic Energy Central School, Kaiga', score: '', scoreLabel: '' },
  ];
  const LIBRARY_MEDIA = { type: 'screenshot', label: 'localhost:8080/library', images: [
    { src: 'assets/lib-1-dashboard.jpg', url: 'localhost:8080/library/dashboard', alt: 'Library dashboard with book, member and loan stats and recent transactions' },
    { src: 'assets/lib-2-books.jpg', url: 'localhost:8080/library/books', alt: 'Book catalogue with search, categories, shelf and availability' },
    { src: 'assets/lib-3-issue.jpg', url: 'localhost:8080/library/issue', alt: 'Issue a book form with member lookup, due date and loan rules' },
  ] };
  function upgrade(c) {
    if (!c || typeof c !== 'object') return c;
    if (c.experience) for (const k of Object.keys(CERTS)) if (c.experience[k] == null) c.experience[k] = JSON.parse(JSON.stringify(CERTS[k]));
    if (c.experience) {
      upgradeCerts(c.experience.certificates);
      if (c.experience.certLead === 'Internship letters and course certificates. Tap any certificate to view it in full.') c.experience.certLead = CERTS.certLead;
    }
    // 12th and 10th join Education once (no marks shown); removing them in the dashboard sticks
    if (c.about && Array.isArray(c.about.education) && !c.about.schoolingAdded) {
      if (!c.about.education.some(e => /atomic energy/i.test(e.school || ''))) c.about.education.push(...JSON.parse(JSON.stringify(SCHOOLING)));
      c.about.schoolingAdded = true;
    }
    // Online Library Management: the old illustration becomes 3 app screens that play like a video
    const projects = c.work && c.work.projects;
    if (Array.isArray(projects)) projects.forEach(p => {
      const m = p && p.media;
      if (/library/i.test(p.name || '') && m && m.type === 'art' && (m.images || []).every(i => /library-art\.svg$/.test(i.src || ''))) p.media = JSON.parse(JSON.stringify(LIBRARY_MEDIA));
    });
    const s = c.site = c.site || {};
    if (s.github == null) s.github = 'https://github.com/MDLukhmaan';
    if (s.githubHandle == null) s.githubHandle = 'MDLukhmaan';
    if (c.about && !c.about.born && !c.about.bornSet) { c.about.born = 'Born 9 November 2004'; c.about.bornSet = true; }
    if (c.home) {
      if (!c.home.status || c.home.status === OLD_STATUS) c.home.status = NEW.status;
      if (c.home.ctaEyebrow === OLD_CTA) c.home.ctaEyebrow = NEW.cta;
    }
    if (c.contact && c.contact.lead === OLD_LEAD) c.contact.lead = NEW.lead;

    // "Databases & Tools" becomes two groups, with the newer tools added
    const sk = c.about && c.about.skills;
    if (Array.isArray(sk)) {
      const i = sk.findIndex(g => /^databases?\s*(&|and)\s*tools$/i.test(String(g.group || '').trim()));
      if (i !== -1) {
        const items = sk[i].items || [];
        const db = items.filter(x => DB_WORDS.test(x)), tools = items.filter(x => !DB_WORDS.test(x));
        const add = (list, more) => more.forEach(m => { if (!list.some(x => x.toLowerCase() === m.toLowerCase())) list.push(m); });
        add(db, ['Oracle SQL']);
        add(tools, ['Antigravity', 'Adobe Express', 'Claude Code']);
        sk.splice(i, 1, { group: 'Databases', items: db }, { group: 'Tools', items: tools });
      }
      // XAMPP joins Tools once (if you remove it later in the dashboard, it stays removed)
      const t = sk.find(g => /^tools$/i.test(String(g.group || '').trim()));
      if (t && !c.about.xamppAdded) {
        t.items = t.items || [];
        if (!t.items.some(x => /^xampp$/i.test(x))) t.items.splice(Math.min(4, t.items.length), 0, 'XAMPP');
        c.about.xamppAdded = true;
      }
    }
    return c;
  }
  window.LKUpgrade = upgrade;
})();
