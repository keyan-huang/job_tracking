# Insight report format

The reply between `===BEGIN===` and `===END===` is one JSON object. The website computes every chart (where applications stop, gap mix, years asked, what moved forward had in common, skill demand) from `facts` and the server's groups, so charts aren't repeated here. Everything else fills one report section. The helper (`cleanReport` in `helper/jobpot.mjs`) keeps only these fields and trims long text.

```json
{
  "facts": [
    {
      "jobId": "<id from the prompt>",
      "group": "forward | stopped | waiting",
      "level": "entry | mid | senior | staff | manager | null",
      "yearsAsked": 5,
      "field": "B2B software",
      "requirements": [
        {
          "name": "Design systems",
          "type": "hard | soft | seniority | field",
          "required": true,
          "resume": "shown | partly | missing",
          "linkedin": "shown | partly | missing | null",
          "portfolio": "shown | partly | missing | null"
        }
      ],
      "likelyGap": "hard | soft | seniority | field | unclear | null"
    }
  ],

  "userYears": 4,
  "verdict": "One sentence, under 30 words, naming the main reason.",
  "summary": "3–5 sentences with counts, the second pattern, and what can't be judged yet.",
  "findings": [
    { "type": "seniority", "text": "Roles asking 6+ years moved you forward 1 in 23 times.", "confidence": "confirmed | likely | unknown" }
  ],

  "profile": {
    "sources": {
      "resume":    { "score": 78, "targetTitle": true, "topSkills": 4, "results": 5, "topGapEvidence": "Mentioned", "datesMatch": true },
      "linkedin":  { "score": 54, "targetTitle": false, "topSkills": 3, "results": 2, "topGapEvidence": "None", "datesMatch": true },
      "portfolio": null
    },
    "missing": ["portfolio"],
    "checklist": [
      { "ok": false, "text": "LinkedIn headline says \"UX Designer\"; you're applying as \"Product Designer\"." }
    ]
  },

  "peers": {
    "people": 23,
    "companies": 9,
    "typicalYears": { "low": 6, "high": 9 },
    "userYears": 4,
    "missingProjects": [
      { "name": "Built or scaled a design system", "detail": "Component library, tokens, and docs used by several teams", "count": 15, "you": "mentioned only" }
    ],
    "missingSkills": [
      { "name": "Mentoring", "type": "soft", "count": 14, "you": "missing | partly" }
    ],
    "matches": [{ "name": "User research", "count": 20 }],
    "note": "Set instead of the lists when fewer than 8 people were found."
  },

  "market": {
    "pay": [
      { "level": "Mid", "low": 133000, "high": 178000, "years": "3–5", "source": "Levels.fyi", "location": "Seattle" }
    ],
    "quotes": [
      { "text": "Recruiters filter on years first, portfolio second.", "source": "Blind, public post", "age": "5 months ago", "url": "https://..." }
    ],
    "notRead": ["Glassdoor: needs sign-in"]
  },

  "fixFirst": [
    {
      "kind": "targeting | project | profile | linkedin_keywords",
      "title": "Aim for roles asking 3–5 years",
      "what": "Change your target titles in Profile to mid-level roles.",
      "size": "5 minutes | a weekend | 1–2 weeks | 1 month",
      "why": "Could affect 9 of 27 stopped applications."
    },
    {
      "kind": "linkedin_keywords",
      "title": "Add these keywords to LinkedIn",
      "what": "Words that came up most in your jobs and aren't on your LinkedIn yet.",
      "size": "5 minutes",
      "why": "Recruiters search by these.",
      "keywords": [
        { "name": "Design systems", "count": 26, "where": ["Headline", "Skills"], "status": "ready | after_project" }
      ],
      "alreadyOnLinkedin": [{ "name": "Figma", "count": 35 }],
      "headline": "Product Designer | Design systems, user research, accessibility | B2B SaaS"
    }
  ],

  "notEnoughData": ["Soft skills: only 3 interviews."]
}
```

## Rules for the fields

- `facts` covers every application in the prompt, including Waiting ones; the helper uses it for all counts.
- `yearsAsked` is the lowest number the posting states, or `null`.
- `linkedin` and `portfolio` evidence are `null` when that source wasn't provided.
- Every number in `summary`, `findings`, `why`, and `peers` must match a count the helper can rebuild from `facts` or from the peer and market research.
- `peers` never contains names, photos, or profile links. Quote `url` points to the public post, not a person's profile.
- `fixFirst` has 3–5 items, ordered by how many Stopped applications each could affect. Include `linkedin_keywords` only when a LinkedIn PDF was provided.
- With fewer than 5 applications with a known outcome, return only `facts`, `verdict` (how many more outcomes are needed), `profile`, `notEnoughData`, and a `fixFirst` limited to `profile` and `linkedin_keywords` items; set `findings` to an empty list and `peers` and `market` to `null`.
- `headline` is under 220 characters.
