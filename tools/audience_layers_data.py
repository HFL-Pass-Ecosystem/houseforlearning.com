"""The spaces of this site, one for each kind of visitor (see audience_layers.py). Only pages that exist are linked.

"opens" lists what the sign-in service offers today. Anything not built yet goes under "soon" and is shown as planned.
"""

def L(slug, group, name, who, h1, lead, cards, **more):
    return dict(slug=slug, group=group, name=name, who=who, h1=h1, lead=lead, cards=cards, **more)


SITE = {
    "name": "House for Learning", "colours": ("#2b5d8a", "#ffffff", "#f4f1ea"), "contact": "contact.html", "signin": "login.html",
    "address": lambda slug: f"for-{slug}.html" if slug else "choose-your-space.html",
    "lead": "Learners, the partners who teach with us and the people who work here each have a space of their own.",
    "groups": {"customers": "For everyone who learns with us.", "partners": "Schools, trainers, authors, employers, community groups, channels, affiliates and freelancers each have a space.",
               "people": "One space each for direct, indirect and co-working employees."},
    "defaults": {
        "customers": {"cta": ("Join", "join.html"), "opens": ["Your plan and your learning record", "Your courses and certificates", "Your payments"]},
        "partners": {"cta": ("Write to us", "contact.html"), "opens": ["Your member page and learning record", "Author Studio, for people who write and teach"],
                     "soon": ["The online partner account. Until it opens, write to us and a person answers."]},
        "people": {"cta": ("Write to us", "contact.html"), "opens": ["Your learning record and pathways", "Tasks and notes on your own board", "First steps, policies to accept and notices"]},
    },
    "layers": [
        L("customers", "customers", "Learners and families", "For learners of any age, and for parents and guardians.", "Learn something you can use", "Find a course, join a live class, and keep one record of all you learn.", [
            ("Find a course", "Search every course by subject and level.", "courses.html"), ("Learners' hub", "Start from your stage: school, college, work or later life.", "learners.html"),
            ("Career pathways", "See which courses lead to which kind of work.", "career-pathways.html"), ("Live classes", "Webinars and classes with a teacher.", "webinars.html"),
            ("Membership", "What each plan includes.", "membership.html"), ("Help for learners", "Questions, support and how to complain.", "support.html")]),
        L("partners", "partners", "Partner hub", "For organisations and professionals who teach, write, host or bring learners.", "Teach and grow with us", "Bring your learners, your lessons or your place. We bring units, ladders and live classes.", [
            ("Partner with us", "Our services and the partner programme.", "partner.html"), ("The six steps to join", "What each step asks of you, and what happens if something goes wrong.", "partner-path.html"),
            ("For organisations", "How employers, schools and groups use our units.", "organisations.html"), ("Rights and licensing", "Who owns what when we work together.", "rights-and-licensing.html")]),
        L("partners-schools", "partners", "Schools, colleges and academies", "For heads, principals and course leaders.", "Blended learning beside your own teaching", "Use our units and live classes alongside the lessons you already give.", [
            ("How it works for institutions", "From the first call to the first results.", "organisations.html"), ("Courses for school stages", "Primary, secondary and post-secondary.", "learners.html"),
            ("Academies", "Subject academies you can link to.", "academies.html"), ("Safety", "How we keep learners safe.", "safety.html"), ("Session kits", "Ready material for a class or workshop.", "session-kit.html")]),
        L("partners-trainers", "partners", "Trainers and tutors", "For people who teach, coach or assess.", "Teach what you know", "Become a verified tutor, train as a trainer, and lead classes online or in person.", [
            ("Become a verified tutor", "Identity, references and a safety exam come first.", "tutor-join.html"), ("Train the trainer", "A ladder for teaching, coaching and assessing.", "train-ladder.html"),
            ("Session kit for facilitators", "Plans and prompts for running a session.", "session-kit-facilitator.html"), ("Assessments", "How learners are checked fairly.", "session-kit-assessments.html"), ("Our tutors", "Who teaches with us.", "tutors.html")],
          cta=("Become a tutor", "tutor-join.html")),
        L("partners-authors", "partners", "Course authors", "For writers, subject experts and lesson designers.", "Turn your knowledge into a course", "Write a module on screen, send it to a trainer to check, then publish it.", [
            ("Author Studio", "Build a course and follow it to publication.", "author.html"), ("Write a module", "Step by step, one module at a time.", "author-a-module.html"),
            ("LEAP capsules", "Make one short lesson first.", "leap.html"), ("Rights and licensing", "What you own and what you share.", "rights-and-licensing.html"), ("Earning", "How authors and trainers earn.", "earning.html")],
          cta=("Open Author Studio", "author.html")),
        L("partners-employers", "partners", "Employers and small businesses", "For owners, managers and people teams.", "Skills built around the roles in your team", "Onboarding ladders and skill paths shaped to the jobs your people do.", [
            ("For organisations", "Ladders, evidence of skills, and safety first.", "organisations.html"), ("Training by segment", "Training arranged by kind of business.", "training-by-segment.html"),
            ("MSMETech", "Upskilling for micro, small and medium businesses.", "service-msmetech.html"), ("Workplace", "Every task has a condition and a standard.", "workplace.html"), ("Webinars", "Join a class before you decide.", "webinars.html")]),
        L("partners-community", "partners", "Community groups and centres", "For charities, village groups, libraries and local learning centres.", "Learning close to where people live", "Host a class, lend a room or bring a group that is often left out.", [
            ("For community groups", "How groups use our units and live classes.", "organisations.html"), ("Community", "What members do together.", "community.html"),
            ("Lifelong learning", "Courses for every age.", "service-life-long-learning.html"), ("Yoga for life", "Gentle practice for groups.", "yoga.html"), ("Safety", "Rules for working with children and adults.", "safety.html")]),
        L("partners-channels", "partners", "Channel and strategic partners", "For firms and institutions that take our programmes to a country, a region or a sector.", "Bring our programmes to your region", "Name a champion, follow one yearly cycle, and sell only or deliver from start to finish.", [
            ("Partner programme", "Four levels in one network.", "partner.html"), ("The six steps to join", "What each step asks of you.", "partner-path.html"), ("Training by segment", "What suits each kind of buyer.", "training-by-segment.html"), ("How we help", "The support behind you.", "how-we-help.html")],
          soon=["The online partner account. Until it opens, write to us and a person answers.", "One sign-in that switches between your spaces"]),
        L("partners-affiliates", "partners", "Affiliates", "For bloggers, educators, alumni and small firms who recommend our courses.", "Recommend courses you believe in", "Tell people about a course or a class, under a short written agreement.", [
            ("Partner programme", "Where affiliates fit in the network.", "partner.html"), ("Courses", "What you can recommend.", "courses.html"), ("Webinars", "An easy first step for someone new.", "webinars.html"), ("Membership", "What each plan includes.", "membership.html")],
          soon=["Your own referral links", "A record of visits, sign-ups and commission", "One sign-in that switches between your spaces"],
          qa=[("When is commission due?", "Only as your written agreement says, and only for sales that are completed. Nothing is promised on this page."), ("May I speak in your name?", "Use the approved words and pictures, and always say that you are an affiliate."), ("Do I handle the customer's money?", "No. Customers pay us directly.")]),
        L("partners-freelancers", "partners", "Freelancers and subject experts", "For independent specialists who take work by the job.", "Show what you can do, then get paid for it", "Finish a project, build your profile and agree the scope in writing.", [
            ("Start earning", "The four steps.", "earning.html"), ("Career portal", "Open roles, some of them freelance.", "career-portal.html"), ("Project library", "Finish a project to show.", "projects.html"), ("Become a verified tutor", "If you also teach.", "tutor-join.html")],
          opens=["Your member page and learning record", "Your career profile and showcase"],
          soon=["Bidding on projects", "Reviews from the people you worked for", "One sign-in that switches between your spaces"],
          qa=[("How is this different from an indirect employee?", "A freelancer agrees each job with us directly. An indirect employee is sent by an agency, contractor or service firm."), ("Do I pay to be considered for work?", "No. We never charge anyone to be considered for work."), ("Can I keep my record if I change jobs?", "Yes. Your learning record is yours. Papers that belong to a client or an employer stay with them.")]),
        L("employees", "people", "Direct employees", "You are employed by House for Learning and paid through our payroll.", "Your workplace at House for Learning", "Learn as you work, keep your tasks in one place, and grow through clear steps.", [
            ("How we work", "What we expect of each other.", "how-we-work.html"), ("Workplace", "Task, condition and standard.", "workplace.html"), ("Training", "Learning for your role.", "training.html"),
            ("Career portal", "Your profile and next steps.", "career-portal.html"), ("Safety", "Rules that protect learners and staff.", "safety.html")],
          soon=["Employee directory", "Development plan and performance review", "Internal career moves"]),
        L("indirect", "people", "Indirect employees", "You work with us through an agency, a contractor or a service firm.", "Work with us through your own employer", "Get the briefing, the safety rules and the learning you need for the task you were given.", [
            ("How we work", "The same standards apply to everyone.", "how-we-work.html"), ("Onboarding", "First steps before a first task.", "onboarding.html"), ("Safety", "Read this before you meet learners.", "safety.html"),
            ("Assignments", "How a piece of work is set and checked.", "assignments.html"), ("Time log", "Keep a record of your hours.", "timelog.html")],
          opens=["Learning and policies for your assignment", "Tasks on your own board", "Notices from our team"], soon=["Assignment list shared with your employer"],
          qa=[("Who is my employer?", "The agency or firm that hired you. Pay, leave and contract questions go to them."), ("What happens when my assignment ends?", "We close your access on that date. Your learning record stays yours."), ("Can I apply for a direct role?", "Yes. Use the career portal like anyone else.")]),
        L("cowork", "people", "Co-working employees", "You work for us from a co-working centre near you.", "Work from a centre near you", "Have a desk, a quiet place to teach or study, and the same tools as everyone else.", [
            ("Workplace", "How work is organised wherever you sit.", "workplace.html"), ("Live classes", "Teach or join from the centre.", "live-sessions.html"), ("Time tool", "Plan the day.", "time-tool.html"),
            ("Workspace tools", "Workshops, roadmaps and team pages.", "workspace.html"), ("Community", "Meet people who work near you.", "community.html")],
          opens=["Say where you work today", "Tasks on your own board", "Learning record and pathways"], soon=["Desk booking at approved centres", "Virtual rooms that join people in different centres"],
          qa=[("Which centres can I use?", "Only centres we have checked and signed an agreement with."), ("Can I bring a guest?", "Ask the centre first. Every person signs in with their own name."), ("What must I not do at a shared desk?", "Do not leave learner records on screen, and take private calls in a booth.")]),
    ],
}
