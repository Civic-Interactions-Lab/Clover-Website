<div align="center">

# CLOVER Website

[![Hosted Here](https://img.shields.io/badge/Website-50B498?style=flat)](https://clover.nickrucinski.com)
[![API Docs](https://img.shields.io/badge/API%20Spec-blue?style=flat)](https://backend-639487598928.us-east5.run.app/apidocs/)
[![Report Issue on Jira](https://img.shields.io/badge/Report%20Issues-Jira-0052CC?style=flat&logo=jira-software)](https://temple-cis-projects-in-cs.atlassian.net/jira/software/c/projects/GCCB/issues)

<!--
[![Deploy Docs](https://github.com/ApplebaumIan/tu-cis-4398-docs-template/actions/workflows/deploy.yml/badge.svg)](https://github.com/Capstone-Projects-2025-Spring/project-copilot-clone-2/actions/workflows/deploy.yml)
-->

[![Documentation Website Link](https://img.shields.io/badge/-Documentation-brightgreen)](https://civic-interactions-lab.github.io/clover/)

</div>

## Abstract

The CLOVER website provides an interface for users to sign in, view their coding activity, manage class enrollment, and access personalized statistics pulled from the Visual Studio Code extension.

It serves as a companion frontend to the [CLOVER API](https://github.com/TUClover/Clover-API), offering a clean and intuitive UI for students and instructors.

## Tech Stack

- **React** frontend framework
- **Vite** build tool
- **Tailwind CSS** for styling
- **ShadCN** for components
- **Supabase** authentication and database

## Getting Started

### Participant suggestion analytics (optional)

The website's browser SDK identifies signed-in participants and sends its session ID with the study launch form. With PostHog project recording enabled, replay starts on the authorized participant timeline and in study workspaces that load `/assets/clover-workbench.js`. Find the person by their Clover account ID (PostHog distinct ID) and open their recordings. Visible DOM text and ordinary input values are readable; password fields are excluded. This does not redact secrets typed into ordinary editor or terminal text. Hidden form data, console logs and network payloads are not recorded. The editor extension still owns typing and suggestion telemetry.

Build with `VITE_POSTHOG_KEY` (public project token) and `VITE_POSTHOG_HOST` (ingestion host, e.g. `https://us.i.posthog.com`). Use the router's PostHog project to see both services' events on the same account. Set these as GitHub Actions repository variables for Pages, Docker build arguments for the container, or in `.env.local` for Vite. Rebuild after changing them.

In PostHog, create a funnel from `participant_suggestion_list_viewed` to `participant_suggestion_opened` to `participant_suggestion_timeline_navigated`. Break down the open step by `attention_check` to compare which suggestions participants revisit; a missing label means it was not recorded. The `distinct_id` is the signed-in account ID and `exposure_id` identifies the recorded suggestion exposure. These review events carry IDs and metadata; readable suggestion text is in replay snapshots.

### Install Node

Installation instructions for NodeJS can be found [here](https://nodejs.org/en/download)

### Install Dependencies

From the root directory of the project run to install the dependencies

```bash
npm install
```

### Run Dev Server

To run the development server use

```bash
npm run dev
```

### Building the Dockfile
docker build \ 
  --build-arg SUPABASE_URL=<SupabaseURL> \
  --build-arg SUPABASE_KEY= <SupabaseAnonKey> \
  --build-arg BASE_URL=<API URL> -t clover-website:latest .


### Environment Variables

See [.env.example](./.env.example) for where to get all the variables you will need. Mainly a Supabase project and a Google Gemini API key.

## Add an intro video to a study pre-survey

1. In the admin dashboard, create a new survey with a **YouTube video link**. Use a video that allows embedding and open the page for responses.
2. Edit the study’s pre-survey, select the new page under **Intro video page**, and save. If the study is already published, edit the published pre-survey used by the participant link.
3. Use **Preview** to check that the video plays and the pre-survey opens afterward. Preview does not save a response.

When YouTube reports that playback ended, participants can rewatch or click **Next page**. Clover saves the video completion on **Next page** before showing the pre-survey. You can view the completion in **Survey Data** by selecting the video page. The record includes the video ID and indicates that playback reached the end; it does not measure watch time or attention. Use a separate video page for each study if participants should watch it again.

## Post-survey debrief

After a participant completes their study’s published post-survey, the confirmation page explains Attention Checks and links to their **Event Timeline**. The API verifies enrollment and the saved response before returning the participant’s recorded suggestions, editor context, and typing from sessions linked to the study. The dashboard and debrief use the study’s configured survey ID, so no special query flag is needed on the post-survey link.

## Contributing

We welcome contributions! Please open issues, submit pull requests, or reach out with suggestions.

1. Fork the repo
2. Create your branch (`git checkout -b feature/thing`)
3. Commit your changes (`git commit -am 'Add thing'`)
4. Push to the branch (`git push origin feature/thing`)
5. Open a pull request

## License

This project is licensed under the MIT License. See [LICENSE](./LICENSE.md) for details.

## Collaborators

[//]: # " readme: collaborators -start "

<table>
<tr>
    <td align="center">
        <a href="https://github.com/jaimenguyen168">
            <img src="https://avatars.githubusercontent.com/u/77992599?v=4" width="100;" alt="Jamie"/>
            <br />
            <sub><b>Jaime</b></sub>
        </a>
    </td>
    <td align="center">
        <a href="https://github.com/AntonioMongeluzi">
            <img src="https://avatars.githubusercontent.com/u/93612712?v=4" width="100;" alt="Antonio"/>
            <br />
            <sub><b>Antonio</b></sub>
        </a>
    </td>
    <td align="center">
        <a href="https://github.com/sophiem18">
            <img src="https://avatars.githubusercontent.com/u/125143591?v=4" width="100;" alt="Sophie"/>
            <br />
            <sub><b>Sophie</b></sub>
        </a>
    </td>
    <td align="center">
        <a href="https://github.com/NicholasRucinski">
            <img src="https://avatars.githubusercontent.com/u/48574032?v=4" width="100;" alt="Nick"/>
            <br />
            <sub><b>Nick</b></sub>
        </a>
    </td>
    <td align="center">
        <a href="https://github.com/tus40499">
            <img src="https://avatars.githubusercontent.com/u/157192065?v=4" width="100;" alt="Jack"/>
            <br />
            <sub><b>Jack</b></sub>
        </a>
    </td>
    <td align="center">
        <a href="https://github.com/ApplebaumIan">
            <img src="https://avatars.githubusercontent.com/u/9451941?v=4" width="100;" alt="ApplebaumIan"/>
            <br />
            <sub><b>Ian Tyler Applebaum</b></sub>
        </a>
    </td>
</tr>
</table>

[//]: # " readme: collaborators -end "
