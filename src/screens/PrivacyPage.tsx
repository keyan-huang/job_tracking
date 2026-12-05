const UPDATED = 'December 3, 2026'
const ISSUES_URL = 'https://github.com/keyan-huang/job_tracking/issues'

export function PrivacyPage() {
  return (
    <div className="shell">
      <header className="topbar">
        <a className="wordmark" href="#">
          Jobpot
        </a>
        <a className="link" href="#">
          Back to Jobpot
        </a>
      </header>
      <main className="page privacy">
        <h1>Privacy policy</h1>
        <p className="muted">Last updated {UPDATED}</p>

        <p className="lede">
          Jobpot helps you find jobs, apply, and follow up. It has two parts: this website, and a helper app that runs on
          your own computer. This page explains what each part keeps, what goes to outside services, and how to delete it.
        </p>

        <h2>What the website stores</h2>
        <p>Stored in Jobpot’s database on Cloudflare, linked to your account:</p>
        <ul>
          <li>Your name, email, and password (scrambled with PBKDF2, so no one can read it).</li>
          <li>Your resume file and its text, portfolio and LinkedIn links, target job titles, locations, and profile summary.</li>
          <li>Self-identification answers, if you choose to fill them in.</li>
          <li>Answers you typed into application forms, so Jobpot can fill them in next time. Passwords, Social Security numbers, and bank or card details are never saved.</li>
          <li>Jobs found for you (with each posting's description when Jobpot could read it), which ones you applied to, and their status history.</li>
          <li>
            For each application you send with Jobpot's Apply button: a copy of the resume Jobpot attached (its text and
            file name) and of the job description at that moment, so you can see later exactly what you sent. You can mark
            the resume as not known, which removes its copy. It's deleted with the job or your account.
          </li>
          <li>
            What you add on the Job dashboard: saved jobs and applications you add yourself or import, notes, contacts
            (names and how to reach them), last-contact dates, salary, labels, stars, and job descriptions you save.
          </li>
          <li>For a full tracker import, the original source record and its import reference are kept for recovery and to prevent repeat imports. This source copy is not sent to the AI and is deleted with the job or your account.</li>
          <li>
            For Gmail updates: the email’s date, subject, and one short quote. For a newly discovered application:
            the company, job title, and a private hashed message reference to prevent duplicates. These are deleted
            with the job or your account. Never the full email.
          </li>
          <li>The text of the LinkedIn PDF you upload in Profile (not the file). You can remove it at any time.</li>
          <li>
            Tailored resumes, cover letters, message drafts, your Insight report, search settings, and how many AI requests
            were used each day. The report’s comparison with people in similar roles keeps only counts, never their names or
            profile links.
          </li>
        </ul>

        <h2>What stays on your computer</h2>
        <p>
          Each connected Jobpot account has its own private local workspace for the items below. Accounts on the same
          Mac can share your Copilot sign-in, but Jobpot checks the signed-in account before choosing a workspace.
          Separate workspaces do not prevent someone using the same Mac user from accessing that user’s files.
        </p>
        <ul>
          <li>Your Gmail sign-in, if you connect Gmail. It never leaves your computer.</li>
          <li>The Jobpot browser window’s profile, including any job-site logins you make in it.</li>
          <li>Files from each search and document run, deleted automatically after 14 days.</li>
        </ul>

        <h2>The AI</h2>
        <p>
          Jobpot uses your own GitHub Copilot account, running on your computer. Jobpot has no AI service of its own. What
          Copilot sees: your resume, LinkedIn PDF text, portfolio site, profile, and job descriptions (including ones you saved on the Job dashboard or that were saved when you applied); and the text of an email when the rules can’t tell
          what it says; and excerpts of application-confirmation emails to identify the employer and job title for
          missing applications. Your work authorization and sponsorship answers are shared only if you turn that on in Profile.
          Your gender, race, veteran, and disability answers, your saved form answers, and your Job dashboard notes and contacts are never sent to the AI. GitHub
          handles what Copilot receives under its own privacy statement.
        </p>

        <h2>Gmail</h2>
        <p>
          If you connect Gmail, Jobpot asks Google for permission to read your email and create drafts. It searches for
          application confirmations from the past 90 days on the first check, then new confirmations, and for replies
          mentioning companies in your tracked applications. Clear confirmations can add missing applications to your
          dashboard. It never sends email. Drafts are saved for you to review and send yourself. Only application
          details, a private hashed message reference, status, date, subject, and one short quote are uploaded.
          No person reads your email.
        </p>
        <p>
          Jobpot’s use and transfer of information received from Google APIs adheres to the{' '}
          <a className="link" href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. Jobpot never sells Gmail data, uses it for ads, or uses it to train AI
          models.
        </p>

        <h2>Sharing</h2>
        <p>
          Jobpot doesn’t sell or share your data and has no ads, trackers, or analytics. It relies on: Cloudflare, which
          hosts the website and database; GitHub Copilot, through your own account; and Google, only if you connect Gmail.
          The job search browses job sites without signing in. When you generate an Insight report, Copilot also reads
          public pages without signing in: your portfolio, company team pages, salary sites like Levels.fyi, and public
          forum posts. The website uses one cookie to keep you logged in for 7
          days.
        </p>

        <h2>Your choices</h2>
        <ul>
          <li>Edit your details, self-identification, and AI permission in Profile at any time.</li>
          <li>Delete any saved answer in Profile, and disconnect Gmail on the Job dashboard.</li>
          <li>
            Delete your account in Profile. This deletes its data from the database right away and asks the helper to
            clear that account’s local workspace and schedule, without removing other Jobpot accounts on the Mac.
            If the helper is unavailable or still running a search for this account, the website explains how to
            finish local cleanup. Copies in Cloudflare’s automatic database backups are gone within 30 days.
          </li>
        </ul>

        <h2>Contact</h2>
        <p>
          Questions or requests: open an issue on{' '}
          <a className="link" href={ISSUES_URL}>
            Jobpot’s GitHub page
          </a>
          . Issues are public, so don’t include personal details there.
        </p>
        <p className="muted">If this policy changes, the date at the top will change too.</p>
      </main>
    </div>
  )
}
