// Everyday questions, as a visitor types them. The desk was first tried with 40 of them and 18 went wrong: "I want to become
// a nurse" brought up a page on marketing adverts (it has "want" in its title), "career in logistics" was taken for a request
// for a summary (lo-GIST-ics), and "nursing" was not known to be the trade of a "nurse". This file keeps those questions.
// Run: node --test tests/ajan-questions.test.mjs      (works on the library and pathway list shipped in data/)
import test from 'node:test'; import assert from 'node:assert';
process.env.AJAN_REFRESH = 'off';
import { knowledge, matchPathway, searchIndex, askTerms, roots, hasPage } from '../netlify/functions/_ajan_know.mjs';
import { answer, pickStudio, runStudio } from '../netlify/functions/_ajan_core.mjs';

const K = knowledge(), P = K.pathways;
const ask = (q) => answer({ message: q }, K);
const pathwayOf = (a) => (a.studio === 'Pathway Studio' ? (P.pathways.find((p) => a.output.startsWith(`Pathway: ${p.name}\n`) || a.output.includes(`\nPathway: ${p.name}\n`)) || {}).code || 'no pathway named' : 'library');

// [what the visitor types, where it must go]: a pathway code (or several that all fit), or 'library' when it is not a career question
const QUESTIONS = [
  ['I want to become a nurse', 'PT-HS'], ['How do I become a data analyst?', 'PT-DAAA'], ['I want to be a chef', 'PT-HTAL PT-RCAC'], ['I want to work as a truck driver', 'PT-TAM'],
  ['career in logistics', 'PT-LASC'], ['careers in healthcare', 'PT-HS'], ['jobs in solar', 'PT-CEAR'], ['what jobs can I get in banking', 'PT-BAFS'], ['job as a bank teller', 'PT-BAFS'],
  ['I am a nurse, what next?', 'PT-HS'], ['I am a cashier. How do I grow?', 'PT-RAS'], ['what is the career ladder for a teacher', 'PT-EAT'], ['pathway for cybersecurity', 'PT-CADP'],
  ['Where does the Data Analysis and Data Science Practice course lead?', 'PT-DAAA'], ['after nursing course what jobs', 'PT-HS'], ['which course should I take to become a solar installer', 'PT-CEAR'],
  ['courses for accounting', 'PT-AAAT'], ['Which courses lead to a career as a data engineer?', 'PT-DAAA'], ['what should I study to work in a hotel', 'PT-HTAL'], ['my daughter wants to become a lawyer', 'PT-LCAG'],
  ['What does a site supervisor do and how do I get there?', 'PT-CAB'], ['farming career', 'PT-AFAF'], ['How can I move from cashier to store manager?', 'PT-RAS'], ['IT jobs', 'PT-SAIS'], ['I want to become a programmer', 'PT-SAIS'],
  ['Where does the welding course lead?', 'PT-MAF PT-CAB PT-SRAAH PT-AAEV PT-EOGAP'], ['What can I do after the electrician course?', 'PT-CAB PT-UPWAG PT-MAF'], ['how to become an electrician', 'PT-CAB PT-UPWAG PT-MAF'],
  // a role and nothing else
  ['welder', 'PT-MAF PT-CAB PT-SRAAH PT-AAEV PT-EOGAP'], ['nursing', 'PT-HS'], ['data engineer', 'PT-DAAA PT-SAIS'], ['solar installer', 'PT-CEAR'],
  // not career questions: the library answers, or the desk says that it has no page
  ['What is HFL Pass?', 'library'], ['how much does a course cost', 'library'], ['Tell me about House for Learning', 'library'], ['good job!', 'library'], ['what is your role?', 'library'],
  ['lead generation course', 'library'], ['I lost my job and need help', 'library'], ['How do I reset my password?', 'library'], ['hello', 'library'], ['Summarise this for me', 'library'],
  ['What is a phygital marketplace?', 'library'], ['privacy policy', 'library'], ['jobs at House for Learning', 'library'], ['what is the role of AI in healthcare', 'library'], ['I want a job to support my family', 'library'],
  ['write a cover letter for a nurse job', 'library'], ['manager', 'library'], ['solar', 'library'], ['leadership course', 'library'],
];

test('everyday questions about careers and courses reach the right pathway, and other questions do not', () => {
  const wrong = [];
  for (const [q, want] of QUESTIONS) { const got = pathwayOf(ask(q)); if (!want.split(' ').includes(got)) wrong.push(`"${q}": wanted ${want}, got ${got}`); }
  assert.deepEqual(wrong, []); assert.ok(QUESTIONS.length >= 50);
});

test('a pathway answer names the role it matched, the careers, the courses and where it leads', () => {
  const a = ask('I want to become a nurse');
  assert.match(a.output, /(?:^|\n\n)Pathway: Healthcare services\n/); assert.match(a.reply, /^Pathway Planner \(Career Desk\) used the Pathway Studio:\n\n/); assert.equal(a.desk, 'Career Desk'); // a career question is the Career Desk's, whatever words it came in
  assert.equal(ask('What can I do after the electrician course?').also, 'Learning Desk'); assert.match(ask('Which courses lead to a career as a nurse?').reply, /\(Career Desk\) used the Pathway Studio/); assert.match(a.output, /Your words matched: Nurse \(a role at L3 Process owner\)/); assert.match(a.output, /Careers this pathway opens, level by level/);
  assert.match(a.output, /Courses on House for Learning suggested for this pathway \(\d+\)/); assert.ok(a.links.length >= 3); assert.ok(a.links.every((l) => l.url.startsWith('/') || l.url.startsWith('https://hfl-phygital-markets.com/')));
  assert.match(ask('pathway for zzzz').output, /I could not match your words to one pathway yet\. Tell me the career you have in mind, for example "data engineer", "nurse" or "solar installer"\./);
  for (const example of ['data engineer', 'nurse', 'solar installer']) assert.equal(ask(example).studio, 'Pathway Studio', example); // the examples the desk gives must work when typed
});

test('word forms: the trade and the person who does it are read as one', () => {
  const share = (a, b) => roots(a).some((r) => roots(b).includes(r));
  for (const [a, b] of [['nursing', 'nurse'], ['welding', 'welder'], ['teaching', 'teacher'], ['farming', 'farmer'], ['driving', 'driver'], ['baking', 'baker'], ['accounting', 'accountant'], ['programming', 'programmer'], ['electrician', 'electric'], ['therapist', 'therapy'], ['plumbing', 'plumber'], ['editing', 'editor']]) assert.ok(share(a, b), `${a} / ${b}`);
  for (const [a, b] of [['caring', 'car'], ['career', 'car'], ['programmer', 'programme'], ['banking', 'banana'], ['nurse', 'nursery']]) assert.ok(!share(a, b), `${a} / ${b}`);
  assert.deepEqual(roots('car'), []); assert.deepEqual(roots('नर्स'), ['नर्स']); // a word in another script is left as it is assert.ok(roots('x'.repeat(40)).length <= 4);
  const name = (q) => { const m = matchPathway(P, q); return m ? P.pathways[m.pathway].code : null; };
  assert.equal(name('nursing'), 'PT-HS'); assert.equal(name('baking'), 'PT-FABP'); assert.equal(name('banker'), 'PT-BAFS');
  assert.equal(matchPathway(P, 'I want to become a nurse').sure, true); assert.equal(matchPathway(P, 'welder').bare, true); assert.equal(matchPathway(P, 'a welder who wants to move abroad').bare, false);
  assert.equal(matchPathway(P, 'I want a job to support my family').sure, false); // "family" is a word of five sectors: it points to none of them
  assert.equal(name('jobs at House for Learning'), null); // our own name is not the pathway "Commercial houses"
  assert.equal(name('PLC programmer'), 'PT-MAF'); assert.equal(name('programmer'), 'PT-SAIS'); // a listed role keeps its own pathway
});

test('the search looks for the subject of a question, not for its filler words', () => {
  assert.deepEqual(askTerms('I want to be a chef'), ['chef']); assert.deepEqual(askTerms('What is HFL Pass?'), ['hfl', 'pass']); assert.deepEqual(askTerms('Please tell me how to find courses on solar'), ['course', 'solar']);
  assert.deepEqual(askTerms('Where does the welding course lead?'), ['welding', 'course']); assert.deepEqual(askTerms('lead generation course'), ['lead', 'generation', 'course']); // "lead" is dropped only from "where does it lead"
  assert.deepEqual(askTerms('how much does a course cost'), ['course']); assert.deepEqual(askTerms('cost accounting course'), ['cost', 'accounting', 'course']);
  assert.deepEqual(askTerms('How long is the data science course?'), ['data', 'science', 'course']); assert.deepEqual(askTerms('long division'), ['long', 'division']); assert.deepEqual(askTerms('what how who'), []);
  const top = (q) => { const info = {}, r = searchIndex(K.index, q, 3, undefined, info); return { first: r[0] ? r[0].url : null, show: info.show }; };
  assert.deepEqual(top('Tell me about House for Learning'), { first: '/about.html', show: true }); assert.deepEqual(top('What is House for Learning?'), { first: '/about.html', show: true });
  assert.equal(top('lead generation course').first, '/learn-flagship-gl-01.html'); assert.equal(top('How do I join?').first, '/join.html'); assert.equal(top('membership price').first, '/membership.html'); assert.equal(top('contact').first, '/contact.html');
  assert.match(top('How long is the data science course?').first, /^\/(?:learn|pathway-course)[a-z0-9-]*\.html$/); assert.equal(top('How long is the data science course?').show, true);
  for (const q of ['What is HFL Pass?', 'Can I pay by bank transfer?', 'I lost my job and need help', 'refund', 'Is this accredited?', 'What is a phygital marketplace?', 'zzzz qqqq', 'what how who']) assert.equal(top(q).show, false, q); // no page is about these: none is shown
  assert.equal(top('courses').show, true); assert.equal(top('nursing').show, true); assert.equal(top('solar').show, true);
  assert.equal(hasPage(K.index, '/contact.html'), true); assert.equal(hasPage(K.index, '/nope.html'), false); assert.equal(hasPage(null, '/contact.html'), false);
});

test('when no page answers, the desk says so and shows no unrelated pages', () => {
  for (const q of ['What is HFL Pass?', 'Can I pay by bank transfer?', 'How do I reset my password?', 'refund']) {
    const a = ask(q); assert.match(a.reply, /searched our library and did not find a page that answers this yet\. Tell me a little more, or send a document and choose what you want made from it\. If it helps, the contact page is linked below\.$/, q);
    assert.deepEqual(a.sources, [], q); assert.deepEqual(a.links, [{ title: 'Contact House for Learning', url: '/contact.html' }], q); assert.equal(a.studio, null);
  }
  const none = answer({ message: 'refund' }, { index: [{ t: 'Home', u: '/', d: 'Welcome' }], pathways: null, from: 'test' }); // a library without a contact page: nothing is promised
  assert.match(none.reply, /made from it\.$/); assert.deepEqual(none.links, []);
  const a = ask('lead generation course'); assert.match(a.reply, /can help with this\. These pages in our library are the closest to your question:\n1\. Lead Generation for Small Businesses/); assert.ok(a.sources.length >= 1);
  assert.deepEqual(ask('IT jobs').sources, []); // a pathway answer does not carry pages that are about something else ("job card")
});

test('a greeting, a thank-you and "who are you" get a plain answer, not a list of pages', () => {
  const hello = 'Hello, I am the Ajan SNS desk. Ask me anything, speak to me, or send a document, and tell me what you would like made from it.';
  for (const q of ['hello', 'Hi', 'namaste', 'good morning']) assert.equal(ask(q).reply, hello, q);
  for (const q of ['thank you', 'Thanks!', 'ok thanks', 'thank you so much', 'good job!', 'well done']) { const a = ask(q); assert.equal(a.reply, 'You are welcome. Ask me anything else, or send a document and tell me what to make from it.', q); assert.deepEqual(a.sources, []); assert.equal(a.studio, null); }
  for (const q of ['ok', 'Okay.', 'bye', 'no thanks', 'got it']) assert.equal(ask(q).reply, 'All right. I am here when you need me: ask a question, or send a document.', q);
  for (const q of ['who are you', 'What are you?', 'what is your role?', 'what do you do', 'What is Ajan SNS?']) assert.match(ask(q).reply, /^I am the Ajan SNS desk\. I can read: PDF; /, q);
  assert.match(ask('what can you do').reply, /^I can read: PDF; /);
  assert.notEqual(ask('thank you for the course on solar, where does it lead').reply.slice(0, 15), 'You are welcome'); // a real question that starts politely is still answered
  assert.equal(answer({ message: 'thanks', files: [{ name: 'a.txt', text: 'The campus plan must be approved by 15 March 2027. '.repeat(4) }] }, K).studio, 'Summary Studio'); // with a document, the document is the request
});

test('a studio asked for by name with nothing to work on says what it needs', () => {
  for (const [q, studio] of [['Summarise this for me', 'Summary Studio'], ['make a checklist', 'Checklist and SOP Studio'], ['Please write a letter', 'Letter and Email Studio'], ['write a cover letter for a nurse job', 'Letter and Email Studio'], ['can you prepare a quotation', 'Quote and Proposal Studio']]) {
    const a = ask(q); assert.match(a.reply, new RegExp(` can do that with the ${studio}\\. Send the document it should be made from, or type the text here \\(a few lines are enough\\)\\.$`), q); assert.equal(a.studio, null);
  }
  const long = 'Please write a letter to the supplier. ' + 'We ordered forty desks on 3 March and only thirty arrived. The invoice shows forty. Ask them to deliver the other ten by 20 March or correct the invoice. '.repeat(2);
  assert.equal(ask(long).studio, 'Letter and Email Studio'); // with a few lines, the studio does the work
});

test('a studio is picked by whole words only', () => {
  assert.equal(pickStudio('logistics report for the port', false), 'summary'); assert.equal(pickStudio('logistics', true), 'table'); // "logistics" is not a request for the gist
  assert.equal(pickStudio('corporate strategy for the separate teams to generate growth', true), 'table'); // no "rate" in it: nothing asks for a quotation
  assert.equal(pickStudio('give me a quotation for these rates', false), 'quote'); assert.equal(pickStudio('the gist please', false), 'summary'); assert.equal(pickStudio('quotes and prices', false), 'quote');
  assert.equal(pickStudio('what are the deadlines and tasks', false), 'actions'); assert.equal(pickStudio('totals by column in this spreadsheet', false), 'table'); assert.equal(pickStudio('a newsletter for parents', false), 'letter');
});

test('long and hostile questions are answered quickly', () => {
  const t = performance.now();
  for (const p of ['nursing welding teaching ', 'I want to become a ', 'where does the course lead ', 'after the course what jobs ', 'how much does it cost ', 'programmer programming coding IT ', 'aaaaing bbbber ccccor ddddian ']) { answer({ message: p.repeat(400) }, K); matchPathway(P, p.repeat(4000)); searchIndex(K.index, p.repeat(400)); askTerms(p.repeat(4000)); }
  answer({ message: 'where does ' + 'a '.repeat(1900) + 'lead' }, K); answer({ message: 'do ' + 'x '.repeat(1900) + 'cost' }, K); answer({ message: 'after ' + 'b '.repeat(1900) }, K);
  assert.ok(performance.now() - t < 3000, `${Math.round(performance.now() - t)} ms`);
});

test('a quotation or a reply letter is the visitor\'s own draft: the desk signs nothing and promises nothing', () => {
  const letter = runStudio('letter', 'We received your order of 12 March. The goods arrived two days late and one box was damaged in transit. Please tell us how you will put this right.');
  assert.match(letter.output, /^Draft reply for you to check, sign and send\n\nDear Sir or Madam,/); assert.match(letter.output, /With regards,$/);
  assert.ok(!/Ajan SNS|our team|House for Learning/i.test(letter.output)); // not signed by us, so it cannot read as our promise to reply
  const quote = runStudio('quote', 'Please quote for 20 laptops at Rs. 45,000 each and 5 printers at Rs. 12,000 each, delivered to Bengaluru.');
  assert.match(quote.output, /^Quotation draft for you to complete and send\nValid for 30 days\./); assert.match(quote.output, /Check every price and total before you send this\.$/);
  assert.ok(!/a person|we will|our team|confirms/i.test(quote.output)); assert.match(quote.output, /Rs\. 45,000/);
  assert.match(runStudio('quote', 'a quotation please').output, /• Add your items and quantities\./); // no bracketed placeholder
  const a = answer({ message: 'Can I pay by bank transfer?' }, K); assert.ok(!/has your request|will be passed|will reply|get back to you/i.test(a.reply));
  // an instruction in front of pasted text is not part of the text the studio works on
  const typed = answer({ message: 'Please draft a reply to this: We received your order of 12 March. The goods arrived two days late and one box was damaged in transit. Please tell us how you will put this right.' }, K);
  assert.equal(typed.studio, 'Letter and Email Studio'); assert.ok(!/draft a reply to this/i.test(typed.output)); assert.match(typed.output, /We note the following: We received your order of 12 March\./);
  // and the instruction decides which studio works, not a word of the pasted text ("quotation" below)
  const sum = answer({ message: 'Summarise this: The campus plan must be approved by 15 March 2027. We should send the quotation to the supplier before the end of the week. The budget is Rs. 4,50,000 and the team will review progress every Monday morning.' }, K);
  assert.equal(sum.studio, 'Summary Studio'); assert.ok(!/Summarise this/.test(sum.output)); assert.match(sum.output, /campus plan must be approved/);
  assert.equal(answer({ message: 'Make a checklist: First switch off the main supply. Then check that the breaker is open. Next test for dead with an approved tester. Finally fit the lock and the tag before work starts.' }, K).studio, 'Checklist and SOP Studio');
  assert.equal(answer({ message: 'List the actions: The campus plan must be approved by 15 March 2027. We should send the quotation to the supplier before the end of the week. The team will review progress every Monday.' }, K).studio, 'Action Plan Studio');
  const short = answer({ message: 'Summarise this: too short' }, K); assert.ok(!short.studio || /too short/.test(short.output + short.reply)); // with little after the colon nothing is cut away
});
