# Skillbridge guide for career services

Career services accounts run Skillbridge: they verify members, keep the community safe, maintain the skills catalogue and learning resources, post announcements and events, and read the tracer results. You start on the **Dashboard** after signing in. The header shows the label *Admin*, and your sections are **Community · Dashboard · Jobs · Messages · Notifications**. Tracer results and the other admin pages are in the Dashboard's own menu. The Dashboard item shows how many verifications and reports are waiting. Only career services can open the admin pages; graduates and employers have their own.

## 1. Getting an account

Admin accounts cannot sign up on the website. Someone with access to the server creates the first one:

```bash
npm run create-admin -- "First" "Last" careers@yourschool.edu.ph "AStrongPassword1"
```

After that, an admin can make any verified member an admin under **Users** (see below).

## 2. Overview

The **Overview** (your Dashboard) shows members, careers and community statistics, verified alumni by employment status, and buttons for waiting verifications and open reports. Tiles with a link open the matching list.

## 3. Verifications

Each person waiting shows what they entered at sign-up: for graduates, the school, degree program, student ID number and graduation year; for employers, the organization's details.

- **Verify**: they get an email and a notification and can use everything.
- **Send back**: write what they need to correct. They fix it and send it again.

## 4. Users

Search by name, email or organization, and filter by role and status. For each person you can:

- **Suspend**: they are signed out everywhere and cannot sign in; their posts and jobs are hidden. **Reinstate** reverses it.
- **Change role**: alumni, employer or career services. A role is offered only if the person has the details it needs (degree details for graduates, an organization for employers).

You cannot suspend yourself or change your own role, and Skillbridge always keeps at least one career services account.

## 5. Reports, posts and jobs

**Reports** groups reports by the post, comment, job, profile or message they are about, with each reason and note. For each group choose:

- **Keep, nothing wrong**: closes the reports.
- **Hide post / Hide comment / Hide job / Suspend account / Delete message**: removes it and closes every report about it.

The **Handled** tab keeps a record of past decisions.

**Posts** and **Jobs** list everything with filters (with open reports, hidden). **Hide** removes an item from everyone's view without deleting it; **Show again** restores it. Applicants to a hidden job still see their own application.

## 6. Catalogue

- **Skills**: the list members choose from. Add skills, or **Retire** ones no longer used (people and jobs that already list them keep them).
- **Certificates and licences**: names members typed are marked *Typed by a member*. **Approve** one (fixing its spelling if needed) to suggest it to everyone; **Retire** to stop suggesting it.
- **Learning resources**: the courses, workshops and practice suggested in skill gaps and development plans. Only resources marked **Reviewed** (provider and cost checked) are suggested. Skillbridge never makes up courses. The starter resources are placeholders from the proposal: confirm or replace their providers and costs before real use.

## 7. Match weights

How much each part counts in every match: skills, certificates and licences, experience and preferences. The proposal's defaults are 50, 20, 20 and 10; the four must add up to 100. A change applies to every score straight away. Applications keep the score they had when they were sent.

## 8. Announcements and events

- **Announcements**: a title, the message, who sees it (everyone, alumni only or employers only), an optional link, and an optional **Show until** date. They appear in **From career services** beside the community feed and on the Events page.
- **Events**: name, description, start and end (Philippine time), place (or "Online"), audience and a registration link. Upcoming events show on the home feed and the Events page; past ones move to "Past events".

## 9. Tracer results

**Tracer results** summarizes the graduate tracer survey for verified alumni: response rate, employment status, and every multiple-choice question, plus curriculum suggestions. Filter by **batch** and **degree program**.

To protect privacy, any group with **fewer than 5 responses is hidden**, and a question answered by fewer than 5 people is hidden too.

**Download CSV** gives totals for each batch and degree program (again leaving out groups under 5), ready for the registrar, the department or CHED reports.

## 10. Sent emails

While no mail server is set up, every email Skillbridge sends is kept under **Sent emails**. Use it to help a member who did not receive a link.
