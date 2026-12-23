#!/usr/bin/env python3
"""Gives a visitor real, useful content on pages that used to show only "Sign in first".
Run after build_vidyapeetha.py, build_lms_pages.py and build_my_learning.py:  python3 tools/build_before_signin.py
Everything is written between <!-- before:start --> and <!-- before:end -->, so a second run changes nothing.
Signed-in members do not see these parts (assets/before.js). Drawings come from tools/drawing-kit (needs node).
Every sentence must match what the page and its service really do: the facts for tutors are in netlify/functions/vidyapeetha.mjs
(exam 10 questions, 15 minutes, 80%; clearance under 6 months old, 3 for home visits; renewal 12 or 3 months; share 70/30)."""
import json, pathlib, re, subprocess, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'
SPRITE = 'assets/draw/icons.svg'
A, Z = '<!-- before:start -->', '<!-- before:end -->'
_specs = []


def draw(**spec):
    """Queue a drawing; it is drawn by the kit in one go at the end."""
    _specs.append(spec)
    return f'@@DRAW{len(_specs) - 1}@@'


def item(icon, title, line, to=None, button=None, tone=None):
    d = {'icon': icon, 'title': title, 'line': line}
    if to: d['to'] = to if to.startswith(('#', 'https://')) else '/' + to
    if button: d['button'] = button
    if tone: d['tone'] = tone
    return d


def sec(sid, kicker, h2, body, alt=False):
    return (f'<section class="sec{" alt" if alt else ""} before-signin" id="{sid}" aria-labelledby="{sid}-h"><div class="wrap"><div class="sec-head">'
            f'<p class="kicker">{kicker}</p><h2 id="{sid}-h">{h2}</h2></div><div class="sec-body">{body}</div></div></section>')


# ---------------------------------------------------------------- the tutor page
VIDEO = ('<figure class="bs-video"><video controls playsinline preload="none" width="1280" height="720" poster="assets/videos/from-course-to-career-poster.jpg" '
         'aria-label="Video: From course to career, how a pathway works"><source src="assets/videos/from-course-to-career-3-en.mp4" type="video/mp4">'
         '<track default kind="captions" srclang="en" label="English" src="assets/videos/from-course-to-career-3-en.vtt"></video>'
         '<figcaption>The five steps in 58 seconds, in English, with captions. The voice is made by a computer.</figcaption></figure>')


def quiz(n, q, opts, right, why):
    rows = ''.join(f'<label class="opt-row"><input type="radio" name="tq-{n}" value="{i}" required><span>{o}</span></label>' for i, o in enumerate(opts))
    return f'<fieldset data-correct="{right}" data-why="{why}"><legend>{n}. {q}</legend>{rows}<p class="why" hidden></p></fieldset>'


def tick(value, title, small):
    return f'<li><label><input type="checkbox" value="{value}"><span><strong>{title}</strong><small>{small}</small></span></label></li>'


def tutor():
    five = draw(kind='steps', title='Your five steps', items=[
        item('target', 'Choose your goal', 'Your subject, your language, online or in person.'),
        item('learn', 'Learn in short units', 'Plan a lesson and lead a session, at your own pace.', 'session-kit.html'),
        item('shield', 'Show your skill', 'Your papers, two references and a short safety exam.', '#papers'),
        item('teach', 'Work on real tasks', 'Teach a learner, lead a class or write a course.', '#ways'),
        item('star', 'Earn and grow', 'Keep 70% of each sale. Grow into author and training leader.', '#keep')])
    ways = draw(kind='cards', title='Three ways to share what you know', items=[
        item('teach', 'Tutor', 'One learner or a small group. School subjects, languages, music, a trade.', '#start', 'Start as a tutor', 'learn'),
        item('team', 'Trainer', 'Lead a class or a workshop, for learners or for teams at work.', 'session-kit.html', 'Open the session kit', 'people'),
        item('edit', 'Author', 'Write a course once. Learners join it again and again.', 'author-a-module.html', 'See how to write a module', 'tech')])
    place = draw(kind='compare', title='Online or at the learner’s home',
                 left={'icon': 'computer', 'title': 'Online', 'line': 'Teach from where you are'},
                 right={'icon': 'home', 'title': 'Home visits', 'line': 'Teach where the learner lives'},
                 rows=[{'icon': 'globe', 'label': 'Your learners', 'left': 'Anywhere, in any time zone you choose', 'right': 'In your own city'},
                       {'icon': 'date', 'label': 'Police clearance', 'left': 'Renew once a year', 'right': 'Renew every 3 months'},
                       {'icon': 'family', 'label': 'Learners under 18', 'left': 'A parent within earshot', 'right': 'A parent or guardian at home'},
                       {'icon': 'phone', 'label': 'Each lesson', 'left': 'Quiet room, light on your face', 'right': 'Check in when you arrive and out when you leave'}])
    keep = ('<div class="bs-two"><div><p class="bs-share" aria-hidden="true"><span class="you">You 70%</span><span class="us">Us 30%</span></p>'
            '<p>You keep 70% of each sale. Our 30% pays for the platform, the safety checks and the support around you.</p>'
            '<p>Payments go through the platform, so your records stay in one place.</p></div>'
            '<form class="bs-plan" data-keep data-warm="off" action="#"><h3>Plan your price</h3>'
            '<label>Price for one learner, in your own currency<input type="number" name="price" min="0" max="100000" step="any" value="20" inputmode="decimal"></label>'
            '<label>Number of learners<input type="number" name="seats" min="0" max="10000" step="1" value="5" inputmode="numeric"></label>'
            '<output aria-live="polite">You keep <b data-you>70</b><br>Platform, checks and support: <span data-us>30</span></output>'
            '<p class="form-note">Type your own numbers. This is a planner, and it stays on your screen.</p></form></div>')
    papers = ('<div class="bs-two"><div data-papers><p>Tick what you have. Your ticks stay in this browser.</p><ul class="bs-ticks">'
              + tick('id', 'Photo ID', 'Emirates ID, Aadhaar, passport, driving licence or another national ID.')
              + tick('pcc', 'Police clearance certificate', 'From the police of the area where you live now. Less than 6 months old, or less than 3 months for home visits.')
              + tick('refs', 'Two references', 'Name, relation and phone number. One of them from your work.')
              + tick('subjects', 'Your subjects and languages', 'What you teach, and the languages you teach it in.')
              + tick('quiet', '15 quiet minutes', 'For the safety exam: 10 questions, full screen. 80% passes, and you can take it again.')
              + '</ul><p role="status" data-count>0 of 5 ready.</p><p class="form-note">Files can be PDF, JPG or PNG, up to 5 MB each.</p></div><div>'
              + draw(kind='cards', title='Where to get your papers', items=[
                  item('approve', 'UAE: police clearance', 'Ministry of Interior, or Dubai Police in Dubai. Online or in their apps.', 'https://u.ae/en/information-and-services/justice-safety-and-the-law/police-clearance-certificate', 'Open the UAE page', 'care'),
                  item('certificate', 'UAE: private tutor permit', 'From the ministry of labour. No fee, valid for two years. You apply with UAE Pass.', 'https://mohre.gov.ae/en/services/private-tutor-licensing', 'Open the permit page', 'learn'),
                  item('approve', 'India: police clearance', 'Passport Seva, or your local police station.', 'https://www.passportindia.gov.in/', 'Open Passport Seva', 'care'),
                  item('globe', 'Another country', 'Ask the police where you live for a police or good conduct certificate.', 'contact.html#message-form', 'Ask us', 'tech')])
              + '</div></div>')
    checks = draw(kind='line', title='Who does what', items=[
        item('person', 'You', 'Send your details and papers, and pass the safety exam.'),
        {'by': 'your application', 'icon': 'staff', 'title': 'Our desk', 'line': 'Checks your papers and calls your references.'},
        {'by': 'verified', 'icon': 'family', 'title': 'Learners', 'line': 'See your name, subjects, languages, city and the date your clearance is valid until.'}])
    privacy = ('<p>Your ID and your police certificate are opened by our desk only. Learners see that you are verified, never your papers.</p>')
    hour = draw(kind='steps', title='A first lesson of one hour', items=[
        item('voice', '0 to 5 minutes', 'Say hello. Check sound and picture. Tell them today’s plan.'),
        item('question', '5 to 15', 'Ask about the goal. Let the learner try something small.'),
        item('eye', '15 to 30', 'Show one thing, step by step. One is enough.'),
        item('hand', '30 to 50', 'The learner does it. You watch, help and wait.'),
        item('approve', '50 to 55', 'They show it back to you in their own way.'),
        item('date', '55 to 60', 'Agree the next step. Write two lines for the learner or parent.')])
    room = draw(kind='cards', title='Your online room', items=[
        item('eye', 'Camera at eye level', 'You look at the learner, not down at them.', tone='tech'),
        item('idea', 'Light in front of you', 'A window or a lamp behind the screen.', tone='learn'),
        item('voice', 'Test your sound', 'Record ten seconds and listen before each lesson.', tone='people'),
        item('computer', 'Clean screen', 'Open only what the lesson needs before you share it.', tone='calm')])
    tryit = ('<p>What would you do? A warm-up for the safety exam.</p><form class="quiz" action="#" data-warm="off" data-quiz data-pass="80" aria-labelledby="tq-h"><h3 id="tq-h">Quick practice</h3>'
             + quiz(1, 'A 12-year-old joins your online lesson from a bedroom with the door closed.', ['Start quickly, time is short', 'Ask them to open the door or move, with a parent within earshot', 'Turn off your own camera'], 1, 'A parent close by keeps the learner safe, and it protects you too.')
             + quiz(2, 'A learner asks you to move your chat to a private app.', ['Agree, it is easier', 'Agree, but only for homework', 'Stay on the platform and say why, in a friendly way'], 2, 'On the platform there is a clear record for both of you.')
             + quiz(3, 'A learner gets the same answer wrong three times.', ['Show it another way and make the step smaller', 'Give the answer and move on', 'Tell them to study harder'], 0, 'A smaller step gives them something they can do, and then build on.')
             + '<div class="ctas"><button class="btn" type="submit">Check my answers</button><button class="btn btn-ghost" type="reset">Start again</button></div>'
               '<p class="form-status" role="status" tabindex="-1" hidden></p><p class="form-note">This practice is for you. It stays in your browser.</p></form>')
    grow = (draw(kind='steps', title='From learning to leading', items=[
        item('learn', 'Learner', 'Study, practise and build your record.', 'catalogue.html'),
        item('teach', 'Tutor and trainer', 'Teach with a verified profile.', '#start'),
        item('book', 'Author', 'Publish your own course after a trainer reviews it.', 'author.html'),
        item('star', 'Training leader', 'Guide other trainers and set the standard.', 'career-pathways.html')])
        + '<p class="bs-words">A pathway on our platform, in our ecosystem and our communities, is a sure way to an author’s, a trainer’s or an earner’s role. '
          'It gives you a definite place in the marketplace and the workplace, with your own membership card and a chartered deployment. You prove the skill, and you earn and keep the position.</p>'
          '<div class="ctas"><a class="btn" href="career-pathways.html">See course and career pathways</a><a class="btn btn-ghost" href="for-partners-trainers.html">The space for trainers</a></div>')
    care = draw(kind='cards', title='We look after both sides', items=[
        item('time', 'Heard within 24 hours', 'Every concern gets a case number.', 'complaints.html', 'See how it works', 'care'),
        item('law', 'Decided in 5 working days', 'On facts, by our desk. One appeal within 7 days.', tone='learn'),
        item('shield', 'Random checks', 'Our assessors check at any time, so good tutors stand out.', tone='tech')])
    faq = draw(kind='more', title='What people ask first', items=[
        {'icon': 'certificate', 'title': 'Do I need a teaching certificate?', 'line': 'Tell us what you have', 'text': 'Tell us how you learned your subject and who you have helped. Teachers, craftspeople, engineers, artists and retired experts all have something to teach. If your country or subject asks for a licence, send that too.'},
        {'icon': 'time', 'title': 'How long does it take?', 'line': 'You set the pace', 'text': 'The form takes a few minutes and the safety exam 15 minutes. A police certificate is usually the longest part, so ask for it first. An HFL-Pass account is approved by our team, usually within one working day.'},
        {'icon': 'language', 'title': 'Which language can I teach in?', 'line': 'Yours', 'text': 'Any language you teach well. List them all: learners look for a tutor who speaks their language.'},
        {'icon': 'work', 'title': 'Can I teach beside my job or studies?', 'line': 'Yes, you choose your hours', 'text': 'You decide when you teach. If you are employed or a student, look at your contract or ask your school first. The UAE permit asks employed teachers for a letter from their employer.'},
        {'icon': 'book', 'title': 'Can I write courses as well?', 'line': 'Yes', 'text': 'Verified tutors can build a course in Author Studio and send it to a trainer for review. After approval you set the price and publish it.', 'to': '/author.html', 'button': 'Open Author Studio'},
        {'icon': 'repeat', 'title': 'What if I move to a new home?', 'line': 'Send a new certificate', 'text': 'Your police clearance belongs to the area where you live. When you move, upload one from the new area and our desk checks it.'}])
    start = ('<div class="bs-two"><div><p>Tell us what you teach. A person reads every message and writes back by email. You can send this without an account.</p>'
             + draw(kind='steps', title='What happens next', items=[
                 item('message', 'You send this form', 'You get a reference number at once.'),
                 item('email', 'We write back', 'With your next step, by email.'),
                 item('upload', 'You send your papers', 'Only in your signed-in application, where our desk alone can open them.')])
             + '</div><form class="contact" action="#" method="post" data-offline data-subject="Tutor start form" data-thanks="Thank you. Your message has been sent. We reply by email." aria-labelledby="start-h">'
               '<input type="hidden" name="topic" value="Become a verified tutor">'
               '<div class="vh" aria-hidden="true"><label for="t-website">Leave this empty</label><input id="t-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>'
               '<div class="field-row"><div class="field"><label for="t-name">Full name</label><input type="text" id="t-name" name="name" autocomplete="name" maxlength="120" required></div>'
               '<div class="field"><label for="t-email">Email</label><input type="email" id="t-email" name="email" autocomplete="email" maxlength="200" required></div></div>'
               '<div class="field-row"><div class="field"><label for="t-city">City</label><input type="text" id="t-city" name="city" autocomplete="address-level2" maxlength="80" required></div>'
               '<div class="field"><label for="t-country">Country</label><input type="text" id="t-country" name="country" autocomplete="country-name" maxlength="60" required></div></div>'
               '<div class="field-row"><div class="field"><label for="t-subjects">What do you teach?</label><input type="text" id="t-subjects" name="subjects" maxlength="300" required></div>'
               '<div class="field"><label for="t-languages">In which languages?</label><input type="text" id="t-languages" name="languages" maxlength="200" required></div></div>'
               '<div class="field"><label for="t-how">How would you like to share it?</label><select id="t-how" name="how" required><option value="">Choose one</option><option>Tutor, online</option><option>Tutor, home visits</option><option>Trainer, classes and workshops</option><option>Author, written or video courses</option><option>More than one of these</option></select></div>'
               '<div class="field"><label for="t-about">A little about you <span class="opt">(optional)</span></label><textarea id="t-about" name="about" maxlength="1500"></textarea></div>'
               '<label class="check"><input type="checkbox" name="consent" required><span>I agree that <span translate="no">House for Learning</span> may contact me about this message. I have read the <a href="privacy.html">Privacy notice</a>.</span></label>'
               '<div><button class="btn" type="submit">Send my start form</button></div><p class="form-status" role="status" tabindex="-1" hidden></p></form></div>')
    return (sec('journey', 'five steps', 'Share what you know, and earn from it', five + '<div class="bs-two">' + VIDEO
                + '<div><p class="bs-words">You already know something that someone wants to learn. We help you turn it into lessons, a verified name and income.</p>'
                  '<div class="ctas"><a class="btn" href="#start">Send the start form</a><a class="btn btn-ghost" href="#papers">See what you need</a></div>'
                  '<details class="bs-said"><summary>Read the words of this video</summary><p>How can a short course help your career? This video shows how a pathway works. The voice is made by a computer. A pathway has five steps. Step one. Choose a goal, such as a first job, a promotion or a new business. Step two. Learn in short units, at your own pace. Step three. Show your skill, with quizzes and practical tasks. Step four. Work on real tasks, with supervision where safety matters. Step five. Earn and grow. Build a record, and choose your next step. A pathway on our platform, in our ecosystem and our communities, is a sure way to an author’s, a trainer’s or an earner’s role. It gives you a definite place in the marketplace and the workplace, with your own membership card and a chartered deployment. Open Course and career pathways to see the five steps. If you have a question, press Ask us.</p></details></div></div>', True)
            + sec('ways', 'your way', 'Choose how you teach', ways + place)
            + sec('keep', 'your share', 'Teach and keep 70%', keep, True)
            + sec('papers', 'get ready', 'Five things to have ready', papers)
            + sec('checks', 'verified', 'How you become verified', checks + privacy, True)
            + sec('lesson', 'your first lesson', 'Walk in with a plan', hour + room)
            + sec('practice', 'try it', 'Three everyday moments', tryit, True)
            + sec('grow', 'your ladder', 'Where it leads', grow)
            + sec('care', 'safe for everyone', 'Good care for tutors and learners', care + faq, True)
            + sec('start', 'start now', 'Tell us what you teach', start))


# ---------------------------------------------------------------- the sister pages: (kicker, heading, drawing, buttons)
def panel(kicker, h2, items, buttons, extra='', kind='cards', title='What you find here'):
    b = ''.join(f'<a class="btn{"" if i == 0 else " btn-ghost"}" href="{h}">{t}</a>' for i, (h, t) in enumerate(buttons))
    return sec('before', kicker, h2, draw(kind=kind, title=title, items=items) + extra + f'<div class="ctas">{b}</div>', True)


def pages():
    READ = ('catalogue.html', 'Read a first module')
    return {
        'tutor-join.html': tutor(),
        'tutors.html': panel('before you choose', 'What “verified” means', [
            item('passport', 'Photo ID', 'Checked by our desk.', tone='tech'),
            item('approve', 'Police clearance', 'Renewed every year, and every 3 months for home visits.', tone='care'),
            item('call', 'Two references', 'One from work. Our desk calls them.', tone='people'),
            item('shield', 'Safety exam', '80% or more to pass.', tone='learn')],
            [('contact.html#message-form', 'Ask us for a tutor'), ('tutor-join.html', 'Become a tutor')],
            draw(kind='steps', title='A good first lesson', items=[
                item('target', 'Say your goal', 'An exam, a job, a language, a hobby.'),
                item('question', 'Ask for a small try', 'See how the tutor explains one thing.'),
                item('family', 'Stay close', 'For anyone under 18, a parent stays within earshot.'),
                item('repeat', 'Agree the next step', 'Leave with one thing to practise.')])),
        'complaints.html': panel('one clear path', 'You are heard, step by step', [
            item('message', 'You tell us', 'What happened, when and where. Up to 500 characters.'),
            item('time', 'Within 24 hours', 'We confirm that we have it.'),
            item('law', 'Within 5 working days', 'Our desk decides on the facts.'),
            item('repeat', 'One appeal', 'Within 7 days, with new facts. Then it is final.')],
            [('contact.html#message-form', 'Write to us without signing in')],
            draw(kind='cards', title='Someone in danger now? Call first', items=[
                item('call', 'India', '112', tone='care'), item('call', 'UAE', '999', tone='care'), item('call', 'Canada', '911', tone='care')]),
            kind='steps', title='The path'),
        'transcript.html': panel('your proof', 'One page that shows what you can do', [
            item('certificate', 'Certificates', 'Each course you finish, with your score.', tone='learn'),
            item('book', 'Credits', 'One credit is 30 learning hours. They add up.', 'credits.html', 'How credits stack', 'tech'),
            item('star', 'Badges', 'Each has its own code, so anyone can check it.', tone='people')],
            [READ, ('manuals.html#manual-5', 'How a certificate works')]),
        'author.html': panel('for authors and trainers', 'Turn what you know into a course', [
            item('edit', 'Build', 'Modules, lessons, pictures, video links, flashcards and a final check.'),
            item('eye', 'Preview', 'See it as your learner will.'),
            item('staff', 'Review', 'A trainer approves it or tells you what to improve.'),
            item('open', 'Publish', 'It appears under Courses by members. You set the price.'),
            item('wallet', 'Earn', 'You keep 70% of each sale.')],
            [('author-a-module.html', 'Plan your first module'), ('tutor-join.html', 'Become a verified tutor'), ('manuals.html#manual-11', 'Read the short manual')], kind='steps', title='From idea to income'),
        'learn.html': panel('made by members', 'Learn from people who do the work', [
            item('book', 'Lesson by lesson', 'Join a course and go at your own pace.', tone='learn'),
            item('staff', 'Reviewed', 'A trainer checks every course before it is published.', tone='tech'),
            item('certificate', 'Certificate', 'Pass the final check and keep the proof.', tone='people')],
            [READ, ('tutor-join.html', 'Teach your own course')]),
        'members-courses.html': panel('your courses', 'Pick up where you stopped', [
            item('here', 'Your place', 'Each course opens at your next unit.', tone='main'),
            item('report', 'Your progress', 'Units done and your best score.', tone='learn'),
            item('certificate', 'Your certificates', 'Print them or share the code.', tone='people')],
            [READ, ('find.html', 'Find a course')]),
        'home.html': panel('your learning home', 'Five steps, one place', [
            item('member', 'Join', 'Choose a course.'), item('learn', 'Learn', 'Short units, at your pace.'),
            item('approve', 'Check', 'Show what you learned.'), item('certificate', 'Certificate', 'Keep the proof.'), item('stairs', 'Grow', 'Take the next step or a new role.')],
            [READ, ('career-pathways.html', 'See where it leads')], kind='steps', title='Your journey'),
        'timelog.html': panel('small steps', 'Ten minutes a day adds up', [
            item('time', 'Log your minutes', 'Date, minutes and what you learned.', tone='learn'),
            item('target', 'Set a weekly goal', 'Choose one you can keep.', tone='people'),
            item('report', 'See your week', 'Your total and your days in a row.', tone='tech')],
            [READ, ('manuals.html#manual-10', 'Read the short manual')]),
        'record.html': panel('your record', 'Everything you learned, on one page', [
            item('document', 'All your courses', 'Progress, best score and certificate.', tone='learn'),
            item('download', 'Yours to keep', 'Print it, or download it as a spreadsheet.', tone='tech'),
            item('work', 'Ready to show', 'For an employer, a client or a school.', tone='people')],
            [READ, ('manuals.html#manual-9', 'Read the short manual')]),
        'plan.html': panel('your week', 'A plan that fits your day', [
            item('target', 'Tell us your aim', 'Your sector, your community and your minutes a day.'),
            item('date', 'Get your week', 'One small step for each day.'),
            item('repeat', 'Keep going', 'Aim, learn, practise, check, share, rest.')],
            [READ, ('career-pathways.html', 'Choose a pathway')], kind='steps', title='How it works'),
        'board.html': panel('your board', 'What matters today, in view', [
            item('edit', 'Your notes', 'Pick a colour and stick it on.', tone='learn'),
            item('teach', 'From your trainer', 'Notes meant for you.', tone='people'),
            item('approve', 'Done', 'Tick it and feel the progress.', tone='money')],
            [READ, ('manuals.html#manual-6', 'Read the short manual')]),
        'assignments.html': panel('real work', 'Show it by doing it', [
            item('document', 'Read the task', 'You see how it is marked before you start.'),
            item('hand', 'Do the work', 'Use your own workplace, home or workshop.'),
            item('upload', 'Send your proof', 'Add your evidence.'),
            item('message', 'Get feedback', 'Clear notes from a reviewer.')],
            [READ, ('project-library.html' if (SITE / 'project-library.html').exists() else 'how-learning-works.html', 'See how it works')], kind='steps', title='From task to feedback'),
        'my-learning.html': panel('your learning home', 'Your next step is always at the top', [
            item('here', 'Next step', 'Open it and carry on.', tone='main'),
            item('book', 'Your courses', 'All in one list.', tone='learn'),
            item('support', 'Help', 'Close by, in plain words.', 'manuals.html', 'Open the manuals', 'people')],
            [READ, ('find.html', 'Find a course')]),
        'quiz.html': panel('final check', 'Show what you learned', [
            item('book', 'Finish the units', 'Tick each one as you go.'),
            item('question', 'Answer the questions', '70% passes.'),
            item('repeat', 'Try again any time', 'The ones you missed are marked, so you can learn from them.'),
            item('certificate', 'Get your certificate', 'With your name, course and score.')],
            [('how-learning-works.html', 'Try a sample check'), ('find.html', 'Find a course')], kind='steps', title='How it works'),
        'pay.html': panel('join a course', 'Three easy steps', [
            item('book', 'Read first', 'The outline and Module 1 are there for you to read.'),
            item('message', 'Ask to join', 'Tell us the course. Nothing is paid now.'),
            item('email', 'We answer', 'A person writes back by email with your next step.')],
            [('contact.html#message-form', 'Ask to join by message'), READ], kind='steps', title='How to join'),
    }


def render(todo):
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(_specs, f)
    # one drawing a line: the kit prints them joined by newlines, and a drawing holds none
    out = subprocess.run(['node', str(ROOT / 'tools/drawing-kit/draw.js'), f.name, 'en', SPRITE], capture_output=True, text=True, check=True).stdout.rstrip('\n').split('\n')
    pathlib.Path(f.name).unlink()
    assert len(out) == len(_specs), (len(out), len(_specs))
    # no fixed direction: a page read in Arabic or Urdu then turns the drawings too
    out = [o.replace(' dir="ltr"', '', 1) for o in out]
    # ids must differ on a page: the kit names them by title, so nothing to do unless a title repeats
    return {k: re.sub(r'@@DRAW(\d+)@@', lambda m: out[int(m.group(1))], v) for k, v in todo.items()}


HEAD = '<link rel="stylesheet" href="assets/draw/draw.css"><link rel="stylesheet" href="assets/before.css"><script src="assets/before.js"></script>'


def main():
    done = 0
    for name, block in render(pages()).items():
        p = SITE / name; old = s = p.read_text(encoding='utf-8')
        s = re.sub(re.escape(A) + r'.*?' + re.escape(Z), '', s, flags=re.S).replace(HEAD, '')
        s = s.replace('</head>', HEAD + '</head>', 1)
        i = s.index('</section>', s.index('<main')) + len('</section>')     # right after the hero
        s = s[:i] + A + block + Z + s[i:]
        if name == 'tutor-join.html':
            s = s.replace('<meta name="robots" content="noindex">', '<meta name="robots" content="index,follow">')
            hero = '<p>ID, police clearance, two references and a safety exam. Then teach and keep 70%.</p>'
            ctas = '<div class="ctas"><a class="btn" href="#start">Start now</a><a class="btn btn-ghost" href="#journey">Watch how it works</a></div>'
            if hero + ctas not in s: assert hero in s; s = s.replace(hero, hero + ctas, 1)
            s = s.replace('<section class="sec" aria-labelledby="h2-1">', '<section class="sec" id="apply" aria-labelledby="h2-1">')
        if s != old: p.write_text(s, encoding='utf-8'); done += 1
    print(done, 'pages changed')


if __name__ == '__main__': main()
