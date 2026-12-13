(() => {
 const el = id => document.getElementById(id);
 const form = el('batch-form');
 if (!form) return;
 const cases = [
   ['A · Bengaluru',200,16,44,8400],
   ['B · Ratnagiri',160,8,32,7800]
 ];
 const completed = new Set();
 let active = 0;
 function clear() {
   el('batch-result').textContent = '';
   for(let i=0;i<3;i++) el('hint'+i).textContent = '';
 }
 function render(){
   const [title,raw,reject,trim,cost] = cases[active];
   el('batch-name').textContent='Batch '+title;
   el('batch-data').textContent='You receive '+raw+' kg of mangoes. Sorting rejects '+reject+' kg. Peel and stones weigh '+trim+' kg. The total batch cost is ₹'+cost.toLocaleString('en-IN')+'.';
   el('another-batch').textContent=active?'Try batch A':'Try batch B';
   form.reset();clear();
 }
 form.addEventListener('input',clear);
 el('another-batch').onclick=()=>{active=1-active;render();el('mass0').focus()};
 form.addEventListener('submit',event=>{
   event.preventDefault();
   const [,raw,reject,trim,cost]=cases[active], pulp=raw-reject-trim;
   const hints=['Subtract both losses from the incoming weight.','Divide usable pulp by incoming weight and multiply by 100.','Divide total cost by usable kilograms, excluding the losses.'];
   let score=0;
   [pulp,pulp*100/raw,cost/pulp].forEach((answer,i)=>{
     const correct=el('mass'+i).valueAsNumber===answer;
     if(correct)score++;
     el('hint'+i).textContent=correct?'Correct.':hints[i];
   });
   if(score===3)completed.add(active);
   el('batch-result').textContent=score+' of 3 correct. '+(score<3?'Use the hints and try again.':completed.size===2?'Both batches complete. Batch B has a higher yield but costs ₹5 more per usable kg. Explain why yield alone cannot set the quote.':'You found the production cost. Try the other batch and compare the two costs.');
 });
 render();form.hidden=false;
})();