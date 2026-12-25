/* "Ask for a start date" on a course page: name the course in the message form. The visitor can change every word before sending. */
(function () {
  var name = (new URLSearchParams(location.search).get('course') || '').slice(0, 120);
  var topic = document.getElementById('f-route'), text = document.getElementById('f-details');
  if (!name || !topic || !text || text.value) return;
  topic.value = 'Find a course for me';
  text.value = 'Please send me a start date for this course: ' + name;
})();
