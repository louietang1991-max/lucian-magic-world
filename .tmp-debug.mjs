/* temp debug — delete */
import fs from 'node:fs';
const src = fs.readFileSync('.tmp-domtest.mjs', 'utf8');
const marker = "/* ---------------- LEARN hub ---------------- */";
const head = src.split(marker)[0];
const dbg = head + `
ctx.Core.state.settings.familyTopicEnabled = true;
await ctx.FamilyDB.put({ id: 'fam-test1', zh: '婆婆', en: 'Grandma', photoDataUrl: '', audioBlob: null });
const topics = data.getVocabTopics();
console.log('topics ids:', topics.map(t=>t.id).join(','));
console.log('family topic:', JSON.stringify(topics.find(t=>t.id==='family'))?.slice(0,200));
const sc = freshScreen('learn');
const chips = sc.el.querySelectorAll('.topic-chip');
console.log('chip count', chips.length);
console.log('chips with family data', chips.filter(c=>c.dataset.family === '1').length, chips.slice(-2).map(c=>c.getAttribute('data-family')+'|'+c.getAttribute('data-topic')));
process.exit(0);
`;
fs.writeFileSync('.tmp-debug-run.mjs', dbg);
