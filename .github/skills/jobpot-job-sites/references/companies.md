# Company job feeds

183 employers across seven sectors. Each listed public feed returned active jobs when checked on December 2, 2026. A working feed does not guarantee a current role matching the user's title, location, or experience.

## How to use this list

- Choose batches across sectors relevant to the user's field; the order below is not an employer ranking. Rotate the remaining batches across runs when time or job limits prevent checking everything.
- Run the batches sequentially. Each scan updates the same local description cache.
- Keep the user's requested titles, locations, and work types. More companies does not mean permission to broaden those preferences.
- The helper returns at most 80 listings per scan. If `newMatching` exceeds 80, split that batch into smaller commands so later companies are not overlooked.
- Company identifiers below are exact feed identifiers, not necessarily the company's display name. Do not invent a different spelling or assume that a working identifier on one hiring system works on another.
- `notFound` can mean a moved feed, an unavailable service, or a request failure. It does not mean the employer has no openings. Skip unavailable sources for that run; do not bypass blocks or repeatedly retry them.
- Add other employers only after confirming a public Greenhouse, Ashby, or Lever feed. Never require sign-in or send the user's resume to read these listings.

## Design tools, business software and developer platforms (61)

```sh
jobpot scan greenhouse:figma,asana,airtable,dropbox,intercom,boxinc,contentful,braze,checkr,cloudflare,cribl,databricks,dialpad,elastic,fivetran,gitlab,gleanwork,grafanalabs,klaviyo,lattice lever:palantir
jobpot scan greenhouse:launchdarkly,mixpanel,mongodb,netlify,netskope,okta,pagerduty,qualtrics,rubrik,salesloft,tailscale,toast,twilio,workato,zoominfo,zscaler ashby:notion,linear,replit,supabase
jobpot scan ashby:amplitude,ashby,baseten,cambio,claylabs,coderabbit,gitbook,granola,hightouch,incident,ironcladhq,junipersquare,langchain,listenlabs,modal,n8n,permitflow,posthog,render,retell-ai
```

## Consumer products, marketplaces and media (23)

```sh
jobpot scan greenhouse:airbnb,discord,doordashusa,epicgames,everlane,faire,goatgroup,instacart,lyft,nextdoor,peloton,pinterest,reddit,roblox,squarespace,stitchfix,stockx ashby:partiful,quora,substack
jobpot scan lever:alltrails,rover,spotify
```

## Finance, payments and insurance (29)

```sh
jobpot scan greenhouse:adyen,affirm,betterment,bitgo,block,brex,chime,coinbase,earnin,fireblocks,gusto,mercury,monzo,oscar,robinhood,sofi,stripe,upgrade,upstart,wise
jobpot scan ashby:chariot,column,middesk,plaid,ramp,sardine,unit,zip lever:tala
```

## Health, wellbeing and life sciences (15)

```sh
jobpot scan greenhouse:calm,collectivehealth,doximity,flatironhealth,freenome,modernhealth,omadahealth,zocdoc ashby:abridge,ambiencehealthcare,anterior,knownwell,rula,superpower lever:fullscript
```

## Education, learning and public-interest organizations (15)

```sh
jobpot scan greenhouse:artofproblemsolving,clever,codeorg,coursera,donorschoose,duolingo,givedirectly,ixllearning,khanacademy,mozilla,newsela,udacity,wikimedia ashby:speak lever:brilliant
```

## Climate, mobility, hardware and logistics (20)

```sh
jobpot scan greenhouse:agilityrobotics,apptronik,chargepoint,figureai,flexport,pivotbio,planetlabs,redwoodmaterials,relativity,rocketlab,samsara,spacex,verkada,waymo ashby:crusoe,impulse,skydio,watershed lever:voltus,zoox
```

## AI products and research organizations (20)

```sh
jobpot scan greenhouse:anthropic,scaleai ashby:cohere,decagon,distyl,elevenlabs,exa,gumloop,harvey,hex,mercor,openai,paraform,perplexity,pylon,rogo,runway,sesame,sierra,writer
```

## Maintaining the list

Recheck a feed before moving it to another hiring system. Retire invalid identifiers and keep temporarily empty feeds out of the active batches until jobs return. Do not maintain a blanket "skip this company" list: an employer may move systems or publish under a different identifier.
