// Recording prompts. id prefixes: r = read, q = question, k = Kreyòl read.
// Add more any time; never reuse an id.
export const READ = [
  ['r001', 'Good morning, I would like to check the time for the next ferry, please.'],
  ['r002', 'The bus leaves from the station at a quarter past seven.'],
  ['r003', 'Please call me back after four o\'clock this afternoon.'],
  ['r004', 'We need two pounds of conch, one bag of rice, and some limes.'],
  ['r005', 'Turn left at the church, then keep straight until you reach the school.'],
  ['r006', 'My phone number ends in three, six, eight, two.'],
  ['r007', 'The weather report says rain is coming tonight.'],
  ['r008', 'Can you send the receipt to my email address?'],
  ['r009', 'The meeting has been moved from Tuesday to Thursday morning.'],
  ['r010', 'I paid forty-five dollars for the taxi to the airport.'],
  ['r011', 'Set an alarm for six thirty tomorrow morning.'],
  ['r012', 'Play some music from the islands, and turn the volume up.'],
  ['r013', 'What is the cheapest flight to Miami next weekend?'],
  ['r014', 'The children are going to the beach after church on Sunday.'],
  ['r015', 'Please remind me to pay the light bill on Friday.'],
  ['r016', 'Our flight was delayed because of the storm.'],
  ['r017', 'How much does it cost to ship a box to Florida?'],
  ['r018', 'The store opens at nine and closes at six.'],
  ['r019', 'I would like a table for four people at eight o\'clock.'],
  ['r020', 'Send a message to my sister saying I am running late.'],
  ['r021', 'The road by the harbour is closed for repairs this week.'],
  ['r022', 'Add bread, eggs, milk and sugar to my shopping list.'],
  ['r023', 'Junkanoo starts early in the morning on Boxing Day.'],
  ['r024', 'Is the pharmacy on Main Street open on public holidays?'],
  ['r025', 'My grandmother makes the best johnnycake in the family.'],
  ['r026', 'Check my bank balance and show the last three payments.'],
  ['r027', 'The fishermen came back with snapper, grouper and lobster.'],
  ['r028', 'Call the doctor\'s office and book an appointment for Monday.'],
  ['r029', 'The water is very clear, you can see straight to the bottom.'],
  ['r030', 'Twenty-one, thirty-seven, fifty-nine, one hundred and four.'],
  ['r031', 'What time does the cricket match start on Saturday?'],
  ['r032', 'Please speak slowly, I am writing down the address.'],
  ['r033', 'Hurricane season runs from June until the end of November.'],
  ['r034', 'The library has free internet for students after school.'],
  ['r035', 'Navigate to the nearest gas station.'],
  ['r036', 'She sells fresh fruit and vegetables at the market every morning.'],
  ['r037', 'Remind me to water the plants when I get home.'],
  ['r038', 'The concert was cancelled, but they will refund the tickets.'],
  ['r039', 'Translate "thank you very much" into French.'],
  ['r040', 'He has been working at the hotel for almost ten years.']
];
export const QUESTIONS = [
  ['q001', 'Tell us about your favourite food, and how it\'s made.'],
  ['q002', 'Describe the place where you grew up.'],
  ['q003', 'What do you usually do on a Saturday?'],
  ['q004', 'Give someone directions from your home to the nearest shop.'],
  ['q005', 'Tell us about a funny thing that happened to you or a friend.'],
  ['q006', 'What is the best holiday or festival where you are from, and why?'],
  ['q007', 'Explain how to cook a dish you know well, step by step.'],
  ['q008', 'What would you tell a visitor they must see or do in your country?'],
  ['q009', 'Describe your morning routine.'],
  ['q010', 'Tell us about a job you have done, and what a normal day was like.'],
  ['q011', 'What was school like for you as a child?'],
  ['q012', 'Talk about the weather where you live and how it changes through the year.'],
  ['q013', 'If you won a big prize tomorrow, what would you do?'],
  ['q014', 'Tell a story or saying your grandparents used to tell.'],
  ['q015', 'Describe a market, shop or restaurant you like.'],
  ['q016', 'What music do you like, and where do you listen to it?'],
  ['q017', 'Talk about a sport or game you play or watch.'],
  ['q018', 'How has your neighbourhood changed over the years?'],
  ['q019', 'Explain how to get around your island or city without a car.'],
  ['q020', 'What advice would you give a young person starting their first job?']
];
// Haitian Kreyòl read prompts (shown to speakers from Haiti in addition to the English ones).
export const KREYOL = [
  ['k001', 'Bonjou, kijan ou ye jodi a?'],
  ['k002', 'Mwen renmen manje diri ak pwa.'],
  ['k003', 'Ki lè bis la ap pase?'],
  ['k004', 'Lapli ap tonbe depi maten.'],
  ['k005', 'Tanpri, rele m aprè katrè.'],
  ['k006', 'Mwen bezwen achte pen, ze ak lèt.'],
  ['k007', 'Timoun yo ale lekòl a sètè.'],
  ['k008', 'Konbyen sa koute?'],
  ['k009', 'Mwen pral wè fanmi m dimanch.'],
  ['k010', 'Mèsi anpil pou èd ou.']
];
export function buildSession(country, n = 20) {
  const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
  const reads = shuffle(country === 'Haiti' ? [...KREYOL, ...READ] : READ).slice(0, Math.round(n * 0.6)).map(([id, text]) => ({ id, text, kind: 'read' }));
  const qs = shuffle(QUESTIONS).slice(0, n - reads.length).map(([id, text]) => ({ id, text, kind: 'question' }));
  const out = []; let i = 0, j = 0;
  while (i < reads.length || j < qs.length) { if (i < reads.length) out.push(reads[i++]); if (i < reads.length) out.push(reads[i++]); if (j < qs.length) out.push(qs[j++]); }
  return out;
}
