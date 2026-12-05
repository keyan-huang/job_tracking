# Jobpot - Product map

A plain-language guide to what Jobpot does, where each feature lives, and how the parts connect.

This describes the current product in this repository, not future ideas. The live website may differ if the latest changes have not been published. For product decisions and technical details, see [spec.md](spec.md).

## At a glance

| Area | What it helps you do |
| --- | --- |
| [Getting started](#getting-started) | Create an account and tell Jobpot what jobs you want. |
| [Matches](#1-matches) | Find jobs that fit you and prepare applications. |
| [Job dashboard](#2-job-dashboard) | Keep saved jobs, applications, and follow-ups in one place. |
| [Insights](#3-insights) | Learn from applications and decide what to improve. |
| [Profile](#4-profile) | Manage your resume, preferences, connected computer, and privacy choices. |
| [Shared pages and controls](#shared-pages-and-controls) | Switch tabs, log out, and read the privacy policy. |

Jobpot has two parts: the website, where you manage your job search, and a helper that runs on your Mac. The helper connects your computer and your own GitHub Copilot account to the website for searches, application help, and AI writing.

## Getting started

### Create an account or log in

- Create an account with a name, email, and password.
- Existing users can switch to Log in.
- Stay logged in on the device for seven days, unless you log out.
- Read the privacy policy before signing up.

### Set up your profile

New users complete two steps before seeing the main tabs:

1. **Upload a resume.** Drop in a PDF or Word (.docx) file, up to 1.9 MB. Jobpot reads its text to help match jobs.
2. **Choose what to look for.** Add at least one job title and one location. Choose remote, hybrid, or on-site work.

These choices can be changed later in Profile.

### Connect your computer

In **Profile > Your computer**, get a one-time connection code and copy the setup command. Run it on your Mac, then say "jobpot!" to your AI agent to choose a daily search time.

Connecting a computer enables the helper-powered features. It is not required just to add and organize jobs on the Job dashboard.

## 1. Matches

**Purpose:** Find promising jobs and prepare to apply.

### Browse your matches

- See a summary of the last search, including when it ran and how many jobs it found.
- Browse the latest search in three groups:
  - **Closest fit:** Strong matches for your experience.
  - **Reach:** Worth trying, with a gap or two.
  - **Far reach:** Bigger gaps between your experience and the role.
- Expand **Earlier matches** to revisit jobs from previous searches.
- Each job shows its title, company, location, work arrangement when known, source, fit score out of 100, and a short explanation of the match.
- Open the job title to read the original posting.

The score boundaries for the three groups can be changed in Profile.

### Prepare documents

Each match has:

- **Write tailored resume:** Ask the AI to adapt your resume for this job.
- **Write cover letter:** Ask the AI to write a cover letter for this job.
- **Download:** Save a finished document as a PDF.
- **Rewrite:** Generate a new version.

The page shows when a document is being written and lets you retry if writing fails. Writing happens through your connected computer and uses your Copilot account.

### Apply

1. Choose **Apply**.
2. Jobpot opens the application in a separate browser window. Your job-site logins stay in that account's Jobpot browser.
3. Jobpot fills in saved details where possible and attaches the tailored resume if one is ready. Otherwise, it uses your uploaded resume.
4. Review the form, fill in anything missing, and submit it yourself.
5. Back in Jobpot, answer **Applied?**
   - **Yes, I applied:** Move the job to the Job dashboard and record the application.
   - **No, not yet:** Keep the job in Matches.

Answers you typed in the application can be saved for next time whichever answer you choose. Long answers and sensitive details such as passwords and Social Security numbers are not saved.

When you confirm you applied, Jobpot records the resume it attached and the job description when available. These appear under **What you sent** in the Job dashboard.

If there are no matches yet, the page explains whether to connect your computer, set up a search, or wait for the next search.

## 2. Job dashboard

**Purpose:** Manage saved jobs and applications, including ones found outside Jobpot.

### Overview and job list

- See separate counts for applications and saved jobs.
- See how many email-based updates need your review.
- Search by company, job title, location, label, or salary.
- Filter by status or show only starred jobs. Filters with no jobs are hidden.
- Sort by newest applications, recently updated, or company name.
- See each job's company, role, location, label, salary, progress, current status, and application date.
- Change a job's status directly in the table.
- Open a job to see and edit its full record.

### Saved jobs, statuses, and progress

You can choose these statuses:

- Saved
- Applied
- In review
- Recruiter screen
- Assessment
- Interview
- Offer
- Rejected
- Withdrawn

**Saved** means keeping a job for later, not recording a new application. If a job already has an application date and history, changing it to Saved does not erase those facts. Saved jobs are excluded from Gmail checks and Insights.

**No reply (30+ days)** is an automatic label, not a status you choose. It applies to Applied or In review jobs with a known application date and no recorded application, status update, or contact in the last 30 days. Unknown dates stay unknown.

**How far it got** shows the furthest confirmed stage, not just today's status. For example, a job rejected after an interview still shows that it reached Interview.

### Add a job

Use **Add a job** to save an interesting role or record an application made elsewhere.

- Enter the company, job title, and status.
- Optionally add location, salary, job link, label, and notes.
- For applications, enter the application date or leave it unknown.
- Choose Saved if you have not applied.

A job link is optional.

### Import a file

Use **Import a file** to bring in jobs from a spreadsheet or another tracker.

- Choose a CSV file: a simple spreadsheet file saved with a .csv ending.
- Preview each row before saving anything.
- See which rows are new, already in Jobpot, possibly repeated, or cannot be imported.
- Choose whether to keep possible repeats.
- Confirm the import and see how many jobs were added or skipped.

### Gmail

- Connect Gmail to look for replies about your applications.
- See the connected mailbox and when it was last checked.
- Choose **Check Gmail now**, or let Jobpot check during the daily search.
- Clear updates can move an application forward or mark it rejected. Uncertain updates wait for your confirmation.
- Disconnect Gmail to stop these checks.

Gmail is optional and currently limited to approved Google test users. Jobpot can create drafts, but never sends messages for you.

### Inside a job

Opening a job shows these sections:

#### Header

- Open the original posting, if a link exists.
- Add or remove a star.
- Close the job details and return to the list.

#### Progress

- See how far the application reached.
- Set a status and the date it happened, including older updates.
- Read the status history and see whether updates came from you, email, or an import.
- Accept or reject an uncertain status suggestion from email.

#### What you sent

For applications confirmed through Jobpot's Apply flow:

- See which resume Jobpot attached and read its saved text.
- Read the job description saved for that application, if available.
- Keep that record separate from later changes to your resume or the job description.
- Choose **That's not what I sent** if you replaced the attached resume yourself. This removes its saved copy and marks the resume as unknown.

Applications added by hand or imported do not automatically have a record of what you sent. This section is not shown while the job is Saved.

#### Notes

Write and save reminders, conversation notes, interview questions, and follow-up plans.

#### Contacts

- Add a name and an email, profile link, or phone number.
- Identify the person as a referral, recruiter, hiring manager, coffee chat contact, or other contact.
- Open saved email and web links.
- Remove a contact.

#### Documents and messages

- Download an existing tailored resume or cover letter as a PDF.
- For search matches, write those documents from Matches before applying; this section does not create them.
- Choose **Draft message** to write a LinkedIn note and an email.
- Copy the LinkedIn note or email.
- If Gmail is connected and the draft was saved successfully, open Gmail Drafts.
- Rewrite a message or retry a failed draft.

Gmail drafts have no recipient. You choose the recipient, review the text, and send it yourself.

#### Job description

Read, paste, edit, and save a copy of the posting so you still have it after the original is removed.

This editable copy is separate from the description kept under What you sent.

#### Job details

- Edit the title, company, location, salary, and label.
- Add or correct an application date when an application is recorded.
- Record the most recent contact date.
- Edit the job link for jobs added by hand or imported. Links from the daily search stay unchanged.

#### Remove or move a job

- **Jobs from Matches:** Move them back to Matches if you marked them applied by mistake.
- **Jobs added by hand or imported:** Delete the job after confirming. Its notes, contacts, and history are deleted too.

## 3. Insights

**Purpose:** Understand why applications get rejected or go quiet, across all of them, and what to fix first.

### Which applications are included

- Every application except Saved and Withdrawn jobs, whether it came from Matches, manual entry, an import, or Gmail.
- **Moved forward:** reached a recruiter screen or later, even if it was rejected afterwards.
- **Stopped:** rejected before a screen, or no reply 30+ days after a known application date.
- **Still waiting:** applied under 30 days ago or with an unknown date; counted, but not compared yet.

### What the report shows

Sections appear in this order for everyone; only the content changes.

- **Verdict and summary:** the main reason, with its numbers.
- **Where applications stop:** applied, heard back, recruiter screen, interview, offer.
- **Why they stop:** each stopped application as a half-sun, colored by its most likely gap (hard skills, seniority, field, soft skills, or unclear).
- **How often you move forward, by years asked.**
- **What the applications that moved forward had in common:** years asked, tailored résumé, applying within 3 days, fit score.
- **Skills employers asked for:** how many jobs asked, and whether your résumé, LinkedIn, and portfolio show each.
- **Your profile, side by side:** a score and checklist for your résumé, LinkedIn PDF, and portfolio.
- **How you compare:** projects and skills that people already in these roles show and you don't, from public pages (counts only, no names).
- **Market notes:** pay by level from Levels.fyi and labeled community quotes.
- **Fix first:** ranked changes, including LinkedIn keywords with a suggested headline you can copy.
- **Not enough data yet**, and the **applications in this report** (collapsed).

Groups with fewer than 5 applications say "Not enough data yet." With fewer than 5 known outcomes, only your profile side by side and LinkedIn keywords appear. Findings are labeled Confirmed (an employer said so), Likely, or Unknown; they are AI explanations, not employer decisions.

### Generate a report

- Choose **Generate report**. It never runs during the daily search.
- **Waiting for computer** means the request is saved and waiting for your helper; **Generating** means the AI has started (usually 10–25 minutes).
- The last report stays visible, with a note when applications have new outcomes since it was made.
- If the helper does not pick up a request within 10 minutes, the request expires and you can retry.

## 4. Profile

**Purpose:** Keep the information, preferences, and connections that power your search in one place.

Sections appear in this order:

### Summary

Read the short AI-written summary of your experience and when it was written. It is first created during your first daily search.

### Your computer

- Connect your Mac using a one-time code and a copyable setup command.
- See the connected computer, when it was last active, the daily schedule, and the last search result.
- See if the helper on this computer is unavailable.
- Reconnect this account or disconnect it to stop its daily searches.

Each Jobpot account has its own connection, Gmail access, application browser, and schedule. Multiple accounts on one Mac can share the same Copilot sign-in without sharing those Jobpot workspaces.

### Daily search

Shown after search settings have been set up.

- See the scheduled time. Change it through your AI agent, not directly on the website.
- Choose how many jobs to find per day and how long a search may run.
- Set an optional AI request limit.
- Choose job sources: LinkedIn, Indeed, company career pages, Wellfound, Built In, and optional Y Combinator.
- Change the score boundaries for Closest fit and Reach. Lower scores become Far reach.
- Save changes for the next search.

**Current limit:** Copilot cannot guarantee a hard number of AI requests. If a request limit is set, Jobpot blocks the search before using AI. Leaving the field empty allows searches without that request-count limit; it does not mean AI use is free.

### AI usage

- See the number of reported AI requests today and over the last 30 days.
- View a daily bar chart or expand **Show by day** for a list.
- See totals for daily searches, tailored resumes, cover letters, messages, Insights, and Gmail sorting.

This is a usage report, not a spending limit.

### Resume

- See the uploaded file name, upload date, size, and number of words read.
- Download the original file.
- Replace it with a new PDF or Word (.docx) file.

### LinkedIn profile

- Upload the PDF from LinkedIn's More > Save to PDF. Only its text is kept, for the Insight report.
- See the file name, upload date, and number of words read; replace or remove it.

### Your details

- Edit your name, portfolio link, and LinkedIn link.
- View your account email. It cannot be edited here.

### Job search

Add or remove target job titles and locations, and choose remote, hybrid, or on-site work. Keep at least one title and one location. Save these together with Your details using **Save changes**.

### Self-identification

- Optionally save answers for gender, race or ethnicity, veteran status, disability, work authorization, and sponsorship.
- Leave an answer unset to handle it yourself on each application.
- Separately choose whether the AI may use work authorization and sponsorship answers when matching jobs.

Gender, race, veteran, and disability answers are never sent to the AI. Saved answers in this section can be used to fill application forms.

### Saved answers

Review the reusable answers collected from application forms and delete any you no longer want stored.

### Delete account

- Enter your password to confirm permanent deletion.
- Delete the account's online data and ask the helper to clear that account's local workspace and schedule.
- If local cleanup cannot finish, see instructions for completing it.
- Other Jobpot accounts, Gmail drafts, and files you already downloaded remain.

## Shared pages and controls

- **Main navigation:** Switch between Matches, Job dashboard, Insights, and Profile.
- **Account controls:** See the signed-in name and log out from the main app. Log out is also available during setup.
- **Privacy policy:** Available from the sign-in screen and the main app footer, even when signed out. Explains what is stored, what goes to outside services, and how to delete data.
- **Loading and errors:** Screens show when work is loading or running, and explain when something could not be completed.

### Where information goes

- **Jobpot's online database on Cloudflare:** Your resume and profile, LinkedIn PDF text, jobs, application history, saved answers, notes, contacts, documents, insights, settings, and usage records.
- **Your Mac:** The helper's account workspace, Gmail connection, Jobpot browser logins, and temporary work files.
- **GitHub Copilot:** The resume, profile, and job information needed for AI work; unclear application emails may also be analyzed. Work authorization and sponsorship are included only with your permission. Dashboard notes, contacts, saved form answers, and the other self-identification answers are not sent to the AI.
- **Google, if connected:** Gmail access and the email drafts you choose to create.

AI features use your own Copilot account. Helper-powered actions need your connected Mac to be available; keeping it awake is important for scheduled work. Tracking and editing jobs on the website do not require AI.

## How the main journeys connect

- **Find and apply:** Profile preferences > Daily search > Matches > Optional tailored documents > Apply > Confirm submission > Job dashboard.
- **Track a job found elsewhere:** Job dashboard > Add a job or Import a file > Save for later or record the application > Update its progress.
- **Follow up:** Job dashboard > Open a job > Review history, notes, and contacts > Draft message > Review and send it yourself.
- **Improve your next applications:** Insights > Generate report > Fix first > Update your resume or portfolio > Update Profile.
