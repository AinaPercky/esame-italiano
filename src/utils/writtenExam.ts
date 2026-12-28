import type { VerbesTrousDefinition, VerbesTrousAnswerKeyPhrase } from './verbesTrous';
import { validateMotsTrousDefinition, type MotsTrousDefinition, type MotsTrousAnswerKeyPhrase } from './motsTrous';
export type WrittenQuestionType='qcm'|'text'|'reorder'|'verbes_trous'|'mots_trous'|'expression_ecrite';
export type WrittenAnswerKey={correctOptionId?:string;acceptedAnswers?:string[];answers?:Array<string|string[]>;correctOrder?:string[];phrases?:Array<VerbesTrousAnswerKeyPhrase|MotsTrousAnswerKeyPhrase>};
export type WrittenQuestion={id:string;type:WrittenQuestionType;prompt:string;points:number;blank_count?:number;options?:Array<{id:string;label:string}>;items?:Array<{id:string;text:string}>;verbes_trous?:VerbesTrousDefinition;mots_trous?:MotsTrousDefinition;answer_key:WrittenAnswerKey;explanation?:string;manual_review?:boolean;shuffle_options?:boolean;source_quiz_id?:string;source_question_id?:string;time_limit_seconds?:number;audio_url?:string;audio_title?:string;audio_max_plays?:number|null;audio_time_limit_seconds?:number|null};
export type WrittenSection={id:string;title:string;instructions:string;category?:string;group_name?:string;points:number;shuffle:boolean;fixed_position?:boolean;support_text?:string;support_url?:string;support_audio_url?:string;support_audio_title?:string;support_audio_max_plays?:number|null;support_audio_time_limit_seconds?:number|null;questions:WrittenQuestion[]};
export type WrittenExam={id?:string;title:string;description:string;level:string;target_language:string;instruction_language:string;duration_minutes:number;class_ids:string[];opens_at?:string|null;closes_at?:string|null;status:string;display_scale:number|null;expression_writing_max_points?:0|10|20;max_attempts:number;shuffle_sections:boolean;shuffle_questions:boolean;shuffle_options:boolean;navigation_mode:'free'|'sequential';show_score_after_publish:boolean;show_corrections_after_publish:boolean;integrity_settings:{fullscreen:boolean;warn_on_tab_switch:boolean;watermark:boolean};sections:WrittenSection[]};
export const createWrittenExamFromTemplate=(template:WrittenExam):WrittenExam=>({...JSON.parse(JSON.stringify(template)),id:undefined,status:'draft',class_ids:[]});
export type WrittenOrderManifest={sections:string[];questions:Record<string,string[]>;options:Record<string,string[]>;items:Record<string,string[]>};
export type WrittenAttempt={attempt_id:string;status:string;deadline_at:string;started_at:string;question_timer_started_at?:string;answers:Record<string,unknown>;order_manifest:WrittenOrderManifest;exam:any;sections:Array<any>};
export const hasPendingExpressionWritingScore=(attempt:any):boolean=>Number(attempt?.expression_writing_max_points||0)>0&&(attempt?.expression_writing_score===null||attempt?.expression_writing_score===undefined||attempt?.expression_writing_score==='');
export const getWrittenAttemptCorrectionStatus=(attempt:any):string=>hasPendingExpressionWritingScore(attempt)?'expression_pending':attempt?.status||'unknown';
export const DEFAULT_WRITTEN_QCM_TIME_LIMIT_SECONDS=17;
export const DEFAULT_WRITTEN_TEXT_TIME_LIMIT_SECONDS=32;
export const DEFAULT_WRITTEN_EXPRESSION_TIME_LIMIT_SECONDS=900;
export const isExpressionEcriteQuestion=(question:any):boolean=>(question?.type??question?.question_type)==='expression_ecrite';
export const getVerbesTrousPoints=(definition?:Pick<VerbesTrousDefinition,'phrases'|'points_par_phrase'>):number=>{const count=Array.isArray(definition?.phrases)?definition.phrases.length:0;const configured=Number(definition?.points_par_phrase);const perPhrase=Number.isFinite(configured)&&configured>0?configured:3;return count*perPhrase;};
export const normalizeMotsTrousAnswerKey=(answerKey:WrittenAnswerKey):WrittenAnswerKey=>({...answerKey,...(Array.isArray(answerKey.phrases)?{phrases:answerKey.phrases.map((phrase:any)=>({...phrase,mot:String(phrase?.mot||phrase?.parola||'')}))}:{})});
export const countExpressionEcriteWords=(text:unknown):number=>{const cleaned=String(text??'').trim();return cleaned?cleaned.split(/\s+/).length:0;};
export const formatWrittenDurationLabel=(seconds:number):string=>{const safe=Math.max(0,Math.round(Number(seconds)||0));const mins=Math.floor(safe/60);const secs=safe%60;if(mins===0)return `${secs} s`;if(secs===0)return `${mins} min`;return `${mins} min ${secs} s`;};
export const captureLiveExpressionAnswer=(answers:Record<string,unknown>,questionId:string,liveText:string|null|undefined):Record<string,unknown>=>{if(liveText===null||liveText===undefined)return answers;if(answers[questionId]===liveText)return answers;return {...answers,[questionId]:liveText};};
export const getDefaultWrittenQuestionTimeLimit=(question:any):number=>{const type=question?.type??question?.question_type;if(type==='expression_ecrite')return DEFAULT_WRITTEN_EXPRESSION_TIME_LIMIT_SECONDS;return type==='text'||type==='verbes_trous'||type==='mots_trous'?DEFAULT_WRITTEN_TEXT_TIME_LIMIT_SECONDS:DEFAULT_WRITTEN_QCM_TIME_LIMIT_SECONDS;};
export const getWrittenQuestionTimeLimit=(question:any):number=>{const raw=question?.time_limit_seconds??question?.public_data?.time_limit_seconds;const value=raw===undefined||raw===null||raw===''?getDefaultWrittenQuestionTimeLimit(question):Number(raw);return Number.isInteger(value)&&value>=1&&value<=3600?value:getDefaultWrittenQuestionTimeLimit(question);};
export const hasGroupedGapQuestions=(section:any):boolean=>{const questions=Array.isArray(section?.questions)?section.questions:[];if(questions.length<2)return false;const firstType=questions[0]?.type??questions[0]?.question_type;return (firstType==='verbes_trous'||firstType==='mots_trous')&&questions.every((question:any)=>(question?.type??question?.question_type)===firstType);};
export const hasGroupedReadingQuestions=(section:any):boolean=>{const questions=Array.isArray(section?.questions)?section.questions:[];return questions.length>=2&&typeof section?.support_text==='string'&&section.support_text.trim().length>0;};
export const getSectionEffectiveQuestionDurations=(section:any):number[]=>{
 const questions=Array.isArray(section?.questions)?section.questions:[];
 const base=questions.map((question:any)=>getWrittenQuestionTimeLimit(question));
 const audioUrl=String(section?.support_audio_url??'').trim();
 const legacyAudioUrl=String(section?.support_url??'').trim();
 const hasAudio=Boolean(/^https?:[/][/]/i.test(audioUrl)||( /^https?:[/][/]/i.test(legacyAudioUrl)&&(/[.]mp3(?:[?#].*)?$/i.test(legacyAudioUrl)||legacyAudioUrl.toLowerCase().includes('/storage/v1/object/public/learning-audio/'))));
 const rawAudioLimit=Number(section?.support_audio_time_limit_seconds);
 const sum=base.reduce((total:number,item:number)=>total+item,0);
 if(!hasAudio||base.length<2||!Number.isFinite(rawAudioLimit)||rawAudioLimit<=0||sum<=0)return base;
 const target=Math.max(base.length,Math.round(rawAudioLimit));
 if(target>=sum){
  const next=[...base];
  next[next.length-1]+=target-sum;
  return next;
 }
 // A configured group limit is a hard total, not a minimum. Scale question
 // windows proportionally, keep at least one second per question, and put
 // rounding remainder on the final question.
 const distributable=target-base.length;
 const next:number[]=base.map((seconds:number)=>1+Math.floor(distributable*seconds/sum));
 next[next.length-1]+=target-next.reduce((total:number,seconds:number)=>total+seconds,0);
 return next;
};
export const getTimedQuestionIndex=(sections:any[],startedAt:string,now=Date.now()):number=>{const flat=sections.flatMap(section=>getSectionEffectiveQuestionDurations(section));let elapsed=Math.max(0,(now-new Date(startedAt).getTime())/1000);for(let i=0;i<flat.length;i++){const duration=flat[i];if(elapsed<duration)return i;elapsed-=duration;}return flat.length;};
export const getTimedQuestionRemainingSeconds=(sections:any[],index:number,startedAt:string,now=Date.now()):number=>{const flat=sections.flatMap(section=>getSectionEffectiveQuestionDurations(section));if(index<0||index>=flat.length)return 0;const offset=flat.slice(0,index).reduce((sum,d)=>sum+d,0);const deadline=new Date(startedAt).getTime()+(offset+flat[index])*1000;return Math.max(0,Math.ceil((deadline-now)/1000));};
export const formatWrittenExamTimeSaveError=(error:unknown):string=>{
 const value=error&&typeof error==='object'?error as {code?:unknown;message?:unknown}:undefined;
 const message=typeof value?.message==='string'?value.message:'';
 const missingRpc=value?.code==='PGRST202'||(/save_written_exam_question_time_limits/i.test(message)&&/(schema cache|could not find|does not exist)/i.test(message));
 if(missingRpc)return "Supabase ne trouve pas encore le RPC save_written_exam_question_time_limits. Appliquez supabase/migrations/20261110000000_written_exam_question_timers.sql au projet Supabase puis, si nécessaire, exécutez NOTIFY pgrst, 'reload schema';. Le brouillon du sujet a déjà été enregistré, mais pas ses durées individuelles : rouvrez et réenregistrez ce même sujet après la migration.";
 return message||'Enregistrement des limites de temps impossible.';
};
export const formatWrittenExamSaveError=(error:unknown):string=>{
 const value=error&&typeof error==='object'?error as {code?:unknown;message?:unknown}:undefined;
 const message=typeof value?.message==='string'?value.message:'';
 if(/written_exam_questions_question_type_check/i.test(message)){
  return "La base Supabase n’autorise pas encore le type « expression_ecrite » (ou « mots_trous ») dans written_exam_questions. Exécutez la migration supabase/migrations/20261221150000_written_exam_expression_ecrite.sql dans l’éditeur SQL de Supabase (puis réessayez d’enregistrer/publier).";
 }
 return message||'Enregistrement de l’examen impossible.';
};
export const makeId=()=>typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID():`we-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const createSection=(title='Nouvelle section',points=0):WrittenSection=>({id:makeId(),title,instructions:'',points,shuffle:true,questions:[]});
export const createQuestion=(type:WrittenQuestionType='text'):WrittenQuestion=>({id:makeId(),type,prompt:type==='expression_ecrite'?'Sujet d’expression écrite':'Nouvelle question',points:type==='expression_ecrite'?10:1,time_limit_seconds:getDefaultWrittenQuestionTimeLimit({type}),...(type==='expression_ecrite'?{manual_review:true}:{}),...(type==='qcm'?{options:[{id:makeId(),label:'Option A'},{id:makeId(),label:'Option B'}]}:{}),...(type==='reorder'?{items:[{id:makeId(),text:'Premier élément'},{id:makeId(),text:'Deuxième élément'}]}:{}),answer_key:type==='qcm'?{correctOptionId:''}:type==='reorder'?{correctOrder:[]}:(type==='verbes_trous'||type==='mots_trous')?{phrases:[]}:type==='expression_ecrite'?{}:{acceptedAnswers:[]},...(type==='verbes_trous'?{points:3,verbes_trous:{titre:'Verbi riflessivi e presente indicativo',consigne:'Choisissez le verbe qui convient, puis conjuguez-le au présent.',points_par_phrase:3,banque:[],phrases:[]}}:{}),...(type==='mots_trous'?{points:1,mots_trous:{titre:'Mots à trous avec banque',consigne:'Glissez-déposez chaque mot dans le trou de la phrase qui lui correspond.',points_par_phrase:1,banque:[],phrases:[]}}:{})});
const textQ=(prompt:string,points:number,answers:string[],extra:Partial<WrittenQuestion>={}):WrittenQuestion=>({id:makeId(),type:'text',prompt,points,answer_key:{acceptedAnswers:answers},...extra});
const qcmQ=(prompt:string,points:number,options:string[],correct:number):WrittenQuestion=>{const opts=options.map(label=>({id:makeId(),label}));return{id:makeId(),type:'qcm',prompt,points,options:opts,answer_key:{correctOptionId:opts[correct].id}};};
const reorderQ=(prompt:string,points:number,words:string[]):WrittenQuestion=>{const items=words.map(text=>({id:makeId(),text}));return{id:makeId(),type:'reorder',prompt,points,items,answer_key:{correctOrder:items.map(x=>x.id)}};};
const l135Text=`La cucina italiana non è una sola, ma sono molte: ogni regione ha le sue tradizioni, i suoi prodotti e i suoi piatti. Al nord gli abitanti usano molto il burro, il riso e la polenta; al sud, invece, preferiscono l’olio d’oliva, i pomodori, il pesce e le verdure. Anche gli orari sono importanti: gli italiani fanno colazione velocemente, spesso con un cappuccino e un cornetto, mentre il pranzo e la cena sono momenti più lunghi. La domenica, in molte famiglie, i nonni preparano il pranzo e tutti si siedono a tavola insieme per due o tre ore. Gli italiani non bevono mai il cappuccino dopo i pasti e, di solito, non mettono il formaggio sulla pasta con il pesce.\n\nLa ricetta: le lasagne alla bolognese (per 6 persone). Ingredienti: 300 g di sfoglie di pasta, 400 g di carne macinata, 700 ml di salsa di pomodoro, 1 cipolla, 1 carota, 500 ml di besciamella, 100 g di parmigiano, olio e sale. Preparazione: Prima tagli finemente la cipolla e la carota e cuoci in una pentola con un po’ di olio. Poi aggiungi la carne e cuoci per dieci minuti. Dopo versi la salsa di pomodoro e cuoci il ragù a fuoco basso per un’ora. Quando il ragù è pronto, prepara la teglia: metti un po’ di besciamella sul fondo, poi uno strato di pasta, il ragù e il parmigiano. Ripeti fino alla fine degli ingredienti. Infine cuoci le lasagne in forno a 180 gradi per trenta minuti. Prima di servire, aspetti dieci minuti.`;
const l135ComprehensionQuestions:WrittenQuestion[]=[
 textQ('In base al testo, indica se l’affermazione è vera o falsa. Poi giustifica la scelta con una frase completa che riporti un’informazione sulle differenze regionali della cucina italiana.',2,["Vero. La cucina italiana non è una sola, ma sono molte: ogni regione ha le sue tradizioni, i suoi prodotti e i suoi piatti.","È vero: ogni regione ha le sue tradizioni, i suoi prodotti e i suoi piatti."],{manual_review:true,explanation:'Atteso: vero. Accetta ogni giustificazione completa che citi le tradizioni, i prodotti o i piatti diversi delle regioni.'}),
 textQ('Confronta l’affermazione con le informazioni del testo: indica Vero o Falso e scrivi una frase completa che precisi quali ingredienti sono associati al nord e quali al sud.',2,["Falso. Al nord gli abitanti usano molto il burro, il riso e la polenta; al sud preferiscono l’olio d’oliva, i pomodori, il pesce e le verdure.","È falso: al nord si usano burro, riso e polenta, mentre al sud si preferiscono olio d’oliva, pomodori, pesce e verdure."],{manual_review:true,explanation:'Atteso: falso. La risposta deve distinguere gli ingredienti del nord da quelli preferiti al sud.'}),
 textQ('Secondo il testo, indica Vero o Falso. Giustifica la risposta descrivendo brevemente come fanno colazione gli italiani.',2,["Falso. Gli italiani fanno colazione velocemente, spesso con un cappuccino e un cornetto.","È falso: fanno colazione velocemente, spesso con un cappuccino e un cornetto."],{manual_review:true,explanation:'Atteso: falso. Nel testo la colazione è descritta come veloce.'}),
 textQ('Verifica l’affermazione usando il testo: indica Vero o Falso e riscrivi l’abitudine alimentare descritta, con una frase completa.',2,["Vero. Di solito non mettono il formaggio sulla pasta con il pesce.","È vero: gli italiani non mettono di solito il formaggio sulla pasta con il pesce."],{manual_review:true,explanation:'Atteso: vero. La giustificazione deve riprendere l’abitudine descritta nel testo.'}),
 qcmQ('Nel contesto della ricetta, scegli l’opzione che spiega correttamente l’espressione «a fuoco basso».',1,['con poco calore','molto velocemente','nel forno'],0),
 qcmQ('Dopo aver aggiunto la salsa di pomodoro, per quanto tempo deve cuocere il ragù? Seleziona la durata corretta.',1,['dieci minuti','un’ora','trenta minuti'],1),
 qcmQ('Seleziona la sequenza corretta degli ingredienti da disporre nella teglia, seguendo le istruzioni della ricetta.',1,['besciamella → pasta → ragù → parmigiano','pasta → ragù → besciamella → parmigiano','parmigiano → besciamella → pasta → ragù'],0),
 textQ('Calcola la durata complessiva sommando i tre tempi indicati nel testo: cottura della carne, cottura del ragù e cottura in forno. Scrivi il totale in minuti e formula una frase completa.',3,['Il tempo totale è di 100 minuti.','Il tempo totale è di 100 minuti','La cottura totale dura 100 minuti.','La cottura totale dura 100 minuti','Sono 100 minuti in tutto.','Sono 100 minuti in tutto','Il totale è un’ora e quaranta minuti.','Un’ora e quaranta minuti.','100 minuti.','100 minuti'],{explanation:'10 minuti per la carne + 60 minuti per il ragù + 30 minuti al forno = 100 minuti, cioè un’ora e quaranta.'}),
 textQ('Individua nel brano la forma verbale «si siedono». Scrivi il suo infinito, mantenendo il pronome riflessivo se necessario.',3,['sedersi','sedere','L’infinito è sedersi.','L’infinito è sedere.','L’infinito è sedersi','L’infinito è sedere'],{explanation:'L’infinito pronominale è «sedersi»; si accetta anche «sedere».'}),
 textQ('Confronta la cucina del nord e quella del sud usando le informazioni del testo. Indica almeno due ingredienti o prodotti caratteristici per ciascuna zona e rispondi con una frase completa.',3,["Al nord gli abitanti usano molto il burro, il riso e la polenta; al sud, invece, preferiscono l’olio d’oliva, i pomodori, il pesce e le verdure.","Al nord si usano molto burro, riso e polenta, mentre al sud si preferiscono olio d’oliva, pomodori, pesce e verdure.","La cucina del nord usa soprattutto burro, riso e polenta; quella del sud preferisce olio d’oliva, pomodori, pesce e verdure."],{manual_review:true,explanation:'Correggere manualmente. Accetta ogni frase completa che confronti correttamente gli ingredienti del nord e quelli del sud indicati nel testo.'})
];
export const L135_TEMPLATE:WrittenExam={
 title:'L135 – Examen composite',description:'90 points pour les questions · 1 h 45 · compréhension, grammaire, vocabulaire et réordonnement. Expression écrite corrigée séparément sur 10 points.',
 level:'B1',target_language:'it',instruction_language:'fr',duration_minutes:90,class_ids:[],status:'draft',display_scale:100,expression_writing_max_points:10,max_attempts:1,
 shuffle_sections:true,shuffle_questions:true,shuffle_options:true,navigation_mode:'free',show_score_after_publish:true,show_corrections_after_publish:true,
 integrity_settings:{fullscreen:true,warn_on_tab_switch:true,watermark:false},
 sections:[
  {...createSection('Compréhension écrite',20),instructions:'Leggi il testo con attenzione. Per ogni domanda, seleziona Vero/Falso oppure scrivi la risposta richiesta. Quando la domanda chiede una giustificazione, cita un’informazione precisa del testo e formula una frase completa.',support_text:l135Text,questions:l135ComprehensionQuestions},
  {...createSection('Grammaire – Articles',10),instructions:'Complète chaque phrase avec l’article défini ou indéfini qui convient. Écris uniquement l’article manquant et respecte le genre et le nombre du nom.',category:'Articles',questions:[textQ('Completa lo spazio vuoto con l’articolo determinativo o indeterminativo corretto, rispettando il genere e il numero del nome: ___ libro.',2,['il']),textQ('Ho comprato ___ arancia.',2,['un\'','un’']),textQ('___ studenti sono in classe.',2,['gli']),textQ('Vorrei ___ zaino nuovo.',2,['uno']),textQ('___ amica di Luca è gentile.',2,['l\'','l’'])]},
  {...createSection('Grammaire – Conjugaison',10),instructions:'Conjugue chaque verbe au présent de l’indicatif. Pour les verbes pronominaux, écris aussi le pronom réfléchi. Vérifie l’accord avec le sujet.',category:'Conjugaison et verbes',questions:[textQ('Coniuga il verbo «piacere» al presente indicativo e completa la frase in accordo con ciò che piace a Maria: A Maria ___ la musica.',2,['piace']),textQ('Coniuga il verbo «piacere» al presente indicativo e completa la frase in accordo con il soggetto grammaticale plurale: A noi ___ i libri.',2,['piacciono']),textQ('Coniuga al presente indicativo il verbo tra parentesi e inserisci la forma corretta: Io ___ (andare) al lavoro ogni giorno.',2,['vado']),textQ('Coniuga al presente indicativo il verbo tra parentesi alla terza persona plurale: Loro ___ (fare) sport il sabato.',2,['fanno']),textQ('Coniuga al presente indicativo il verbo riflessivo tra parentesi. Non dimenticare il pronome riflessivo: Tu ___ (alzarsi) alle sette.',2,['ti alzi'])]},
  {...createSection('Grammaire – COD/COI',10),instructions:'Remplace le complément indiqué par le pronom personnel correct : pronom direct (COD) ou indirect (COI). Écris le pronom à la place du blanc et respecte la personne, le genre et le nombre.',category:'Pronoms directs et indirects',questions:[textQ('Sostituisci il complemento oggetto diretto «il libro» con il pronome diretto appropriato. Completa la frase: Lo ___ ogni sera.',2,['leggo']),textQ('Sostituisci il complemento indiretto «a Maria» con il pronome indiretto appropriato e completa la frase: ___ telefono domani.',2,['le']),textQ('Sostituisci il complemento oggetto diretto «i ragazzi» con il pronome diretto appropriato e completa la frase: ___ vedo al parco.',2,['li']),textQ('Sostituisci il complemento indiretto «a Luca» con il pronome indiretto appropriato e completa la frase: ___ scrivo un messaggio.',2,['gli']),textQ('Nella risposta, sostituisci «le chiavi» con il pronome diretto corretto: «Hai le chiavi? Sì, ___ ho.»',2,['le'])]},
  {...createSection('Grammaire – Prépositions',10),instructions:'Complète chaque phrase avec la préposition simple ou articulée qui convient. Repère le rapport exprimé (lieu, destination, provenance ou durée) avant de répondre.',category:'Prépositions',questions:[textQ('Completa con la preposizione semplice o articolata corretta per indicare la destinazione: Vado ___ Roma domani.',2,['a']),textQ('Completa con la preposizione corretta da usare con il nome di questo Paese: Completa con la preposizione corretta da usare con il nome di questo Paese: Vivo ___ Madagascar.',2,['in']),textQ('Completa con la preposizione articolata corretta per indicare la posizione del libro rispetto a «il tavolo»: Completa con la preposizione articolata corretta per indicare dove si trova il libro: Il libro è ___ tavolo.',2,['sul','sopra il']),textQ('Completa con la preposizione corretta per indicare il luogo da cui parte una persona: Parto ___ Antananarivo.',2,['da']),textQ('Completa con la preposizione che indica da quanto tempo studi italiano: Studio italiano ___ due anni.',2,['da'])]},
  {...createSection('Grammaire – Possessifs',10),instructions:'Complète chaque phrase avec l’adjectif possessif correspondant au possesseur. Accorde-le avec le nom possédé et ajoute l’article lorsque la construction l’exige.',category:'Adjectifs possessifs',questions:[textQ('Completa con l’aggettivo possessivo corretto per indicare che il fratello appartiene alla persona che parla: Questo è ___ fratello.',2,['mio']),textQ('Completa con l’aggettivo possessivo riferito a Maria. Aggiungi l’articolo se necessario: Maria cerca ___ borsa.',2,['la sua','sua']),textQ('Completa con l’aggettivo possessivo riferito a «noi» e accordalo con «amici». Inserisci l’articolo richiesto: Abbiamo invitato ___ amici.',2,['i nostri','nostri']),textQ('Completa con l’aggettivo possessivo riferito a Luca e Anna. Inserisci l’articolo richiesto: Luca e Anna amano ___ famiglia.',2,['la loro','loro']),textQ('Completa la domanda con l’aggettivo possessivo riferito a «tu» e accordato con «chiavi»: Dove sono ___ chiavi?',2,['le tue','tue'])]},
  {...createSection('Vocabulaire',10),instructions:'Lis chaque consigne et réponds en italien. Selon la question, donne une définition courte, un synonyme, une traduction ou une explication adaptée au contexte.',questions:[textQ('Spiega in italiano, con parole tue, che cosa significa l’espressione culinaria «a fuoco basso».',2,['a fiamma bassa','a fuoco lento']),textQ('Scrivi in italiano una definizione breve della parola «affollato», indicando che cosa caratterizza un luogo affollato.',2,['pieno di persone','molto pieno']),textQ('Scrivi un sinonimo italiano di «veloce» che possa essere usato nello stesso contesto.',2,['rapido','svelto']),textQ('Traduci in italiano l’espressione francese «prendre une décision». Scrivi l’intera espressione, non una sola parola.',2,['prendere una decisione']),textQ('Spiega in italiano il significato del verbo «risparmiare», riferendoti al denaro o alle spese.',2,['spendere meno','mettere da parte denaro'])]},
  {...createSection('Réordonnement',10),instructions:'Rimetti ogni frase nell’ordine corretto. Ricostruisci una frase completa e grammaticalmente corretta usando tutti gli elementi una sola volta; controlla la posizione del soggetto, del verbo e dei complementi.',questions:[reorderQ('Riordina tutti gli elementi proposti per formare una frase italiana completa e grammaticalmente corretta. Usa ogni elemento una sola volta.',2,['Domani','vado','al mercato']),reorderQ('Riordina tutti gli elementi proposti per formare una frase italiana completa e grammaticalmente corretta. Usa ogni elemento una sola volta.',2,['A Maria','piacciono','i romanzi']),reorderQ('Riordina tutti gli elementi proposti per formare una frase italiana completa e grammaticalmente corretta. Usa ogni elemento una sola volta.',2,['Non','ho','capito','la domanda']),reorderQ('Riordina tutti gli elementi proposti per formare una frase italiana completa e grammaticalmente corretta. Usa ogni elemento una sola volta.',2,['Ci','vediamo','dopo','la lezione']),reorderQ('Riordina tutti gli elementi proposti per formare una frase italiana completa e grammaticalmente corretta. Usa ogni elemento una sola volta.',2,['Ieri','abbiamo','visitato','il museo'])]}
 ]
};

const a1Text='Marco vive a Roma. Ha vent’anni e studia italiano all’università. Ogni mattina prende l’autobus per andare a lezione. Nel fine settimana gioca a calcio con i suoi amici. La sera legge un libro o guarda un film.';
const a1TF=[
 ['Marco vive a Roma.',2,0],['Marco ha venticinque anni.',2,1],['Marco studia italiano.',2,0],['Marco va a lezione in treno.',2,1],['Nel fine settimana gioca a calcio.',2,0]
] as const;
export const A1_TEMPLATE:WrittenExam={
 title:'Esame bianco – Italiano A1',description:'80 points pour les questions · 1 h 20 · compréhension, grammaire, vocabulaire et phrases à compléter. Expression écrite corrigée séparément sur 20 points.',
 level:'A1',target_language:'it',instruction_language:'fr',duration_minutes:70,class_ids:[],status:'draft',display_scale:100,expression_writing_max_points:20,max_attempts:1,
 shuffle_sections:true,shuffle_questions:true,shuffle_options:true,navigation_mode:'free',show_score_after_publish:true,show_corrections_after_publish:true,
 integrity_settings:{fullscreen:false,warn_on_tab_switch:true,watermark:false},
 sections:[
  {...createSection('Compréhension écrite',20),instructions:'Leggi il testo e rispondi alle domande nell’ordine proposto. Per le domande Vero/Falso seleziona una sola opzione. Per le risposte aperte, fornisci l’informazione richiesta in italiano; puoi usare una formulazione equivalente corretta.',support_text:a1Text,questions:[
   ...a1TF.map(([prompt,points,correct])=>qcmQ(prompt,points,['Vero','Falso'],correct)),
   textQ('Secondo il testo, in quale città abita Marco? Rispondi in italiano con il nome della città oppure con una frase completa.',2,['Marco abita a Roma.','Marco abita a Roma','Marco vive a Roma.','Marco vive a Roma','Abita a Roma.','Abita a Roma','Vive a Roma.','Vive a Roma','A Roma.','A Roma','Roma.','Roma']),
   textQ('Secondo il testo, indica l’età di Marco. Scrivi il numero seguito da «anni» oppure formula una frase completa.',2,['Marco ha vent’anni.','Marco ha vent’anni','Marco ha vent\'anni.','Marco ha vent\'anni','Ha vent’anni.','Ha vent’anni','Ha vent\'anni.','Ha vent\'anni','Marco ha 20 anni.','Marco ha 20 anni','Ha 20 anni.','Ha 20 anni','20 anni.','20 anni','Venti anni.','Venti anni']),
   textQ('Secondo il testo, quale materia studia Marco? Rispondi in italiano.',2,['Marco studia italiano all’università.','Marco studia italiano all’università','Marco studia italiano all\'università.','Marco studia italiano all\'università','Studia italiano all’università.','Studia italiano all’università','Marco studia italiano.','Marco studia italiano','Studia italiano.','Studia italiano']),
   textQ('Secondo il testo, quale mezzo di trasporto usa Marco per andare a lezione? Rispondi in italiano.',2,['Marco prende l’autobus per andare a lezione.','Marco prende l’autobus per andare a lezione','Marco prende l\'autobus per andare a lezione.','Marco prende l\'autobus per andare a lezione','Marco va a lezione in autobus.','Marco va a lezione in autobus','Va a lezione in autobus.','Va a lezione in autobus','Prende l’autobus per andare a lezione.','Prende l’autobus per andare a lezione','In autobus.','In autobus']),
   textQ('Secondo il testo, con quali persone gioca Marco a calcio nel fine settimana? Rispondi in italiano.',2,['Marco gioca a calcio con i suoi amici.','Marco gioca a calcio con i suoi amici','Gioca a calcio con i suoi amici.','Gioca a calcio con i suoi amici','Gioca con i suoi amici.','Gioca con i suoi amici','Con i suoi amici.','Con i suoi amici','Con gli amici.','Con gli amici'])
  ]},
  {...createSection('Grammaire – Articles',5),instructions:'Complète chaque phrase avec l’article défini ou indéfini correct. Observe le genre et le nombre du nom qui suit.',category:'Articles',questions:[textQ('___ casa è grande.',1,['la']),textQ('Ho ___ libro.',1,['un']),textQ('___ studenti arrivano.',1,['gli']),textQ('Vorrei ___ zaino.',1,['uno']),textQ('___ amica telefona.',1,['un\'','un’'])]},
  {...createSection('Grammaire – Essere / Avere / Stare',5),instructions:'Choisis le verbe indiqué par le sens de la phrase (essere, avere ou stare), puis conjugue-le au présent de l’indicatif selon le sujet.',category:'Essere, avere, stare',questions:[textQ('Completa con la forma corretta del verbo «essere» al presente indicativo: Io ___ italiano.',1,['sono']),textQ('Completa con la forma corretta del verbo «avere» al presente indicativo: Tu ___ un fratello.',1,['hai']),textQ('Completa con la forma corretta del verbo «stare» al presente indicativo: Noi ___ bene.',1,['stiamo']),textQ('Completa con la forma corretta del verbo «essere» al presente indicativo: Loro ___ studenti.',1,['sono']),textQ('Completa con la forma corretta del verbo «avere» al presente indicativo: Lei ___ una penna.',1,['ha'])]},
  {...createSection('Grammaire – Présent',5),instructions:'Conjugue au présent de l’indicatif le verbe donné entre parenthèses. Accorde la terminaison avec le sujet de chaque phrase.',category:'Présent de l’indicatif',questions:[textQ('Coniuga al presente indicativo il verbo tra parentesi e completa la frase: Noi ___ (parlare) italiano.',1,['parliamo']),textQ('Coniuga al presente indicativo il verbo tra parentesi e completa la frase: Tu ___ (vivere) a Tana.',1,['vivi']),textQ('Coniuga al presente indicativo il verbo tra parentesi e completa la frase: Loro ___ (prendere) il bus.',1,['prendono']),textQ('Coniuga al presente indicativo il verbo tra parentesi e completa la frase: Io ___ (andare) a scuola.',1,['vado']),textQ('Coniuga al presente indicativo il verbo tra parentesi e completa la frase: Lei ___ (fare) colazione.',1,['fa'])]},
  {...createSection('Grammaire – Prépositions',5),instructions:'Complète chaque phrase avec la préposition correcte. Identifie si elle exprime une destination, un lieu, une provenance ou une personne qui accompagne.',category:'Prépositions',questions:[textQ('Completa con la preposizione corretta per indicare la destinazione: Vado ___ scuola.',1,['a']),textQ('Completa con la preposizione corretta da usare con il nome di questo Paese: Completa con la preposizione corretta da usare con il nome di questo Paese: Vivo ___ Madagascar.',1,['in']),textQ('Completa con la preposizione articolata corretta per indicare la posizione del libro rispetto a «il tavolo»: Completa con la preposizione articolata corretta per indicare dove si trova il libro: Il libro è ___ tavolo.',1,['sul']),textQ('Completa con la preposizione corretta per indicare il luogo di provenienza: Vengo ___ casa.',1,['da']),textQ('Completa con la preposizione corretta per indicare la persona con cui esco: Esco ___ Maria.',1,['con'])]},
  {...createSection('Grammaire – Possessifs',5),instructions:'Complète chaque phrase avec l’adjectif possessif correspondant au possesseur. Accorde-le avec le nom et ajoute l’article défini lorsque c’est nécessaire.',category:'Possessifs',questions:[textQ('Completa con l’aggettivo possessivo riferito alla persona che parla. Scrivi la forma corretta: Questo è ___ padre.',1,['mio']),textQ('Completa con l’aggettivo possessivo riferito a «tu». Rispetta il genere femminile e inserisci l’articolo se necessario: Questa è ___ casa.',1,['la tua','tua']),textQ('Completa con l’aggettivo possessivo riferito a Luca. Rispetta il genere maschile e inserisci l’articolo se necessario: Luca cerca ___ libro.',1,['il suo','suo']),textQ('Completa con l’aggettivo possessivo riferito a «noi». Rispetta il genere femminile e inserisci l’articolo se necessario: Amiamo ___ scuola.',1,['la nostra','nostra']),textQ('Completa con l’aggettivo possessivo riferito a «loro». Rispetta il plurale maschile e inserisci l’articolo: Sono ___ amici.',1,['i loro','loro'])]},
  {...createSection('Vocabulaire – Traduction malgache → italien',5),instructions:'Traduis chaque mot malgache en italien. Écris un seul mot italien, sans phrase ni explication.',category:'Traduction',questions:[textQ('Traduis en italien le mot malgache « trano ». Écris un seul mot italien.',1,['casa']),textQ('Traduis en italien le mot malgache « rano ». Écris un seul mot italien.',1,['acqua']),textQ('Traduis en italien le mot malgache « boky ». Écris un seul mot italien.',1,['libro']),textQ('Traduis en italien le mot malgache « sekoly ». Écris un seul mot italien.',1,['scuola']),textQ('Traduis en italien le mot malgache « sakafo ». Écris le mot italien le plus adapté au sens général de nourriture.',1,['cibo','pasto'])]},
  {...createSection('Vocabulaire – QCM lexical',5),instructions:'Pour chaque question, lis le mot ou l’indice puis sélectionne une seule réponse parmi les trois propositions.',category:'QCM lexical',questions:[
   qcmQ('Scegli l’aggettivo italiano che esprime il contrario di «grande».',1,['piccolo','alto','lungo'],0),
   qcmQ('Scegli la traduzione francese corretta del nome italiano «la mela».',1,['une pomme','une poire','une banane'],0),
   qcmQ('Scegli la parola italiana che indica un luogo, non un’azione né una qualità.',1,['correre','scuola','veloce'],1),
   qcmQ('Scegli il nome di un giorno della settimana tra le tre opzioni.',1,['gennaio','lunedì','estate'],1),
   qcmQ('Scegli la parola italiana che corrisponde al termine francese «eau».',1,['pane','acqua','latte'],1)
  ]},
  {...createSection('Vocabulaire – Antonymes',5),instructions:'Écris en italien l’antonyme de chaque adjectif proposé. Donne un seul mot qui exprime le sens opposé.',category:'Antonymes',questions:[textQ('Scrivi l’aggettivo italiano di significato opposto a «caldo».',1,['freddo']),textQ('Scrivi l’aggettivo italiano di significato opposto a «alto».',1,['basso']),textQ('Scrivi l’aggettivo italiano di significato opposto a «grande».',1,['piccolo']),textQ('Scrivi l’aggettivo italiano di significato opposto a «facile».',1,['difficile']),textQ('Scrivi l’aggettivo italiano di significato opposto a «vicino».',1,['lontano'])]},
  {...createSection('Compléter les phrases',20),instructions:'Completa ogni frase con la forma verbale corretta. Per ciascun spazio, coniuga il verbo sottinteso o indicato dal contesto al presente indicativo, rispettando la persona del soggetto. Scrivi soltanto la forma necessaria.',questions:[
   textQ('Completa con la forma corretta del verbo «essere» al presente indicativo: Io ___ studente.',2,['sono']),textQ('Completa con la forma corretta del verbo «avere» al presente indicativo: Tu ___ un libro.',2,['hai']),textQ('Completa con la forma corretta del verbo «andare» al presente indicativo: Noi ___ a scuola.',2,['andiamo']),textQ('Completa con la forma corretta del verbo «vivere» al presente indicativo: Lei ___ a Roma.',2,['vive']),textQ('Completa con la forma corretta del verbo «parlare» al presente indicativo: Loro ___ italiano.',2,['parlano']),textQ('Completa con la forma corretta del verbo «essere» al presente indicativo: Voi ___ amici.',2,['siete']),textQ('Completa con la forma corretta dell’espressione «fare colazione» al presente indicativo: Lui ___ colazione.',2,['fa']),textQ('Completa con la forma corretta del verbo «prendere» al presente indicativo: Io ___ il treno.',2,['prendo']),textQ('Completa con la forma corretta del verbo «avere» al presente indicativo: Noi ___ una casa.',2,['abbiamo']),textQ('Completa con la forma corretta del verbo «studiare» al presente indicativo: Tu ___ italiano.',2,['studi'])
  ]}
 ]
}; 
// Reading comprehension includes time to read the source text before answering.
// Open responses receive 90 seconds; QCM receive 50 seconds.
const applyComprehensionTiming=(template:WrittenExam,durationMinutes:number)=>{
 template.duration_minutes=durationMinutes;
 const section=template.sections.find(item=>item.title.toLocaleLowerCase('fr').includes('compréhension écrite'));
 if(section)section.questions=section.questions.map((question,index)=>({...question,time_limit_seconds:(question.type==='qcm'?50:90)+(index===0?(template.level==='A1'?60:90):0)}));
};
applyComprehensionTiming(A1_TEMPLATE,80);
applyComprehensionTiming(L135_TEMPLATE,105);

const compactExamInstructions=(template:WrittenExam)=>{
 template.sections=template.sections.map(section=>{
  const title=String(section.title||'').toLocaleLowerCase('fr');
  const concisePrompt=(prompt:string)=>{
   const value=String(prompt||'').trim();
   const content=value.includes(':')?value.slice(value.lastIndexOf(':')+1).trim():value;
   if(title.includes('préposition'))return 'Completa con la preposizione corretta: '+content;
   if(title.includes('article'))return 'Completa con l’articolo corretto: '+content;
   if(title.includes('conjugaison')||title.includes('présent')||title.includes('essere')||title.includes('compléter les phrases'))return 'Completa con la forma corretta: '+content;
   if(title.includes('cod/coi'))return 'Completa con il pronome corretto: '+content;
   if(title.includes('possessif'))return 'Completa con il possessivo corretto: '+content;
   if(title.includes('réordonnement'))return 'Riordina gli elementi: '+content;
   return value;
  };
  const questions=section.questions.map(question=>({...question,prompt:concisePrompt(question.prompt)}));
  if(title.includes('compréhension écrite'))return {...section,questions,instructions:'Leggi il testo e rispondi alle domande.'};
  const conciseInstructions=[
   {match:'préposition',value:'Completa con la preposizione corretta.'},
   {match:'article',value:'Completa con l’articolo corretto.'},
   {match:'conjugaison',value:'Completa con la forma verbale corretta.'},
   {match:'présent',value:'Completa con la forma verbale corretta.'},
   {match:'essere',value:'Completa con la forma verbale corretta.'},
   {match:'cod/coi',value:'Completa con il pronome corretto.'},
   {match:'possessif',value:'Completa con il possessivo corretto.'},
   {match:'réordonnement',value:'Riordina gli elementi.'},
   {match:'compléter les phrases',value:'Completa con la forma verbale corretta.'}
  ].find(item=>title.includes(item.match))?.value;
  const instruction=String(section.instructions||'').trim();
  const end=instruction.search(/[.!?](?:\\s|$)/);
  return {...section,questions,instructions:conciseInstructions||(instruction&&instruction.length>150&&end>=0?instruction.slice(0,end+1):instruction)};
 });
};
compactExamInstructions(A1_TEMPLATE);
compactExamInstructions(L135_TEMPLATE);

// Mobile browsers may hide the page for OS-level actions (including screenshots and app switching).
// Such visibility changes must never disqualify a written-exam attempt.
export const shouldDisqualifyWrittenExamVisibilityChange=(isMobileDevice:boolean)=>!isMobileDevice;

export function getWrittenExamTotals(exam:Pick<WrittenExam,'sections'|'display_scale'|'expression_writing_max_points'>){
 const raw=exam.sections.reduce((sum,s)=>sum+s.questions.reduce((n,q)=>n+Math.max(0,Number(q.points)||0),0),0);
 const planned=exam.sections.reduce((sum,s)=>sum+Math.max(0,Number(s.points)||0),0);
 const hasExpressionQuestion=exam.sections.some(section=>section.questions.some(isExpressionEcriteQuestion));
  return {raw,planned,normalizedMaximum:exam.display_scale,totalWithExpression:raw+(hasExpressionQuestion?0:Number(exam.expression_writing_max_points||0))};
}
export function sanitizeWrittenExamForSave(exam:WrittenExam):WrittenExam{
 return {
  ...exam,
  sections:exam.sections.map(s=>({
   ...s,
   questions:s.questions.map(q=>{
    if(q.type==='qcm'){
     const options=(q.options||[]).map(o=>({...o,label:String(o.label??'').trim()})).filter(o=>o.label.length>0);
     const correctOptionId=options.some(o=>o.id===q.answer_key.correctOptionId)?q.answer_key.correctOptionId:'';
     return {...q,options,answer_key:{...q.answer_key,correctOptionId}};
    }
    if(q.type==='text'){
     const hasAccepted=Array.isArray(q.answer_key.acceptedAnswers);
     const hasAnswers=Array.isArray(q.answer_key.answers);
     const acceptedAnswers=hasAccepted?q.answer_key.acceptedAnswers!.map(v=>String(v??'').trim()).filter(Boolean):undefined;
     const answers=hasAnswers?q.answer_key.answers!.map(group=>Array.isArray(group)?group.map(v=>String(v??'').trim()).filter(Boolean):[]):undefined;
     return {...q,answer_key:{...q.answer_key,...(hasAccepted?{acceptedAnswers}:{}),...(hasAnswers?{answers}:{})}};
    }
    if(q.type==='reorder'){
     const items=(q.items||[]).map(item=>({...item,text:String(item.text??'').trim()})).filter(item=>item.text.length>0);
     const validIds=new Set(items.map(item=>item.id));
     const prevOrder=(q.answer_key.correctOrder||[]).filter(id=>validIds.has(id));
     const correctOrder=prevOrder.length===items.length?prevOrder:items.map(item=>item.id);
     return {...q,items,answer_key:{...q.answer_key,correctOrder}};
    }
    if(q.type==='verbes_trous'){
     const d=q.verbes_trous;
     const bank=(d?.banque||[]).map(v=>String(v??'').trim()).filter(Boolean);
     const phrases=((q.answer_key.phrases||[]) as VerbesTrousAnswerKeyPhrase[]).map(p=>({...p,verbe:String(p.verbe??'').trim(),reponses:(p.reponses||[]).map(r=>String(r??'').trim()).filter(Boolean)}));
     return {...q,verbes_trous:d?{...d,banque:bank}:d,answer_key:{...q.answer_key,phrases}};
    }
    if(q.type==='mots_trous'){
     const d=q.mots_trous;
     const bank=(d?.banque||[]).map(v=>String(v??'').trim()).filter(Boolean);
     const phrases=((q.answer_key.phrases||[]) as MotsTrousAnswerKeyPhrase[]).map(p=>({...p,mot:String(p.mot??'').trim()}));
     return {...q,mots_trous:d?{...d,banque:bank}:d,answer_key:{...q.answer_key,phrases}};
    }
    return q;
   })
  }))
 };
}

export function validateWrittenExam(exam:WrittenExam):string[]{
 const errors:string[]=[];
 if(!exam.title.trim())errors.push('Le titre est obligatoire.');
 if(!Number.isInteger(exam.duration_minutes)||exam.duration_minutes<1)errors.push('La durée doit être supérieure à zéro.');
 if(!exam.class_ids.length)errors.push('Sélectionnez au moins une classe.');
 if(!exam.sections.length)errors.push('Ajoutez au moins une section.');
 if(exam.max_attempts<1||exam.max_attempts>10)errors.push('Le nombre de tentatives doit être compris entre 1 et 10.');
 if(exam.opens_at&&exam.closes_at&&new Date(exam.closes_at)<=new Date(exam.opens_at))errors.push('La fermeture doit être postérieure à l’ouverture.');
 exam.sections.forEach((s,i)=>{
  if(!s.title.trim())errors.push('Section '+(i+1)+' : titre manquant.');
  if(!s.questions.length)errors.push('Section « '+s.title+' » : ajoutez au moins une question.');
  if((s.support_text||'').includes('{{'))errors.push('Section « '+s.title+' » : remplacez le texte-support de démonstration.');
  if(s.support_url&&!/^https?:\/\//i.test(s.support_url))errors.push('Section « '+s.title+' » : le document support doit utiliser HTTP ou HTTPS.');
  if(s.support_audio_url&&!/^https?:\/\//i.test(s.support_audio_url))errors.push('Section « '+s.title+' » : le fichier audio support doit utiliser HTTP ou HTTPS.');
  const points=s.questions.reduce((n,q)=>n+Number(q.points||0),0);
  if(s.points>0&&points>s.points)errors.push('Section « '+s.title+' » : '+points+' points dépassent le plafond de '+s.points+'.');
  s.questions.forEach((q,j)=>{
   if(!q.prompt.trim()||q.prompt.includes('{{'))errors.push('Question '+(j+1)+' de « '+s.title+' » : énoncé manquant ou canevas à compléter.');
   if(q.audio_url&&!/^https?:\/\//i.test(q.audio_url))errors.push('Question '+(j+1)+' de « '+s.title+' » : le fichier audio doit utiliser HTTP ou HTTPS.');
   if(!Number.isFinite(q.points)||q.points<=0)errors.push('Question '+(j+1)+' : barème invalide.');
    if(q.time_limit_seconds!==undefined&&(!Number.isInteger(q.time_limit_seconds)||q.time_limit_seconds<1||q.time_limit_seconds>3600))errors.push('Question '+(j+1)+' : le temps doit être compris entre 1 et 3600 secondes.');
   if(q.type==='qcm'&&((q.options||[]).length<2||(!q.manual_review&&(!q.answer_key.correctOptionId||(q.options||[]).every(o=>o.id!==q.answer_key.correctOptionId)))))errors.push('QCM '+(j+1)+' : options ou bonne réponse manquante.');
   if(q.type==='text'&&!q.manual_review&&!(q.answer_key.acceptedAnswers?.length||q.answer_key.answers?.length))errors.push('Question texte '+(j+1)+' : ajoutez une réponse acceptée ou activez la correction manuelle.');
   if(q.type==='reorder'&&((q.items||[]).length<2||(!q.manual_review&&(q.answer_key.correctOrder||[]).length!==(q.items||[]).length)))errors.push('Réordonnement '+(j+1)+' : définissez l’ordre attendu de chaque élément.');
   if(q.type==='verbes_trous'&&q.manual_review)errors.push('Question '+(j+1)+' : les verbes à trous sont corrigés automatiquement; désactivez la correction manuelle.');
   if(q.type==='verbes_trous'){const d=q.verbes_trous;const keys=(q.answer_key.phrases||[]) as VerbesTrousAnswerKeyPhrase[];const bank=d?.banque||[];const phrases=d?.phrases||[];if(!d||phrases.length<1||bank.length<phrases.length)errors.push('Question '+(j+1)+' : la banque doit contenir au moins autant de verbes que de phrases.');if(new Set(bank.map(v=>v.trim().toLocaleLowerCase('it-IT'))).size!==bank.length)errors.push('Question '+(j+1)+' : la banque contient des doublons.');if(new Set(keys.map(p=>String(p.verbe||'').trim().toLocaleLowerCase('it-IT'))).size!==keys.length)errors.push('Question '+(j+1)+' : chaque phrase doit avoir un verbe attendu différent.');if(keys.length!==phrases.length||keys.some(p=>!String(p.verbe||'').trim()||!p.reponses?.some(a=>String(a||'').trim())))errors.push('Question '+(j+1)+' : chaque phrase doit avoir un verbe attendu et au moins une conjugaison acceptée.');if(keys.some(p=>!bank.some(v=>v.trim().toLocaleLowerCase('it-IT')===String(p.verbe||'').trim().toLocaleLowerCase('it-IT'))))errors.push('Question '+(j+1)+' : un verbe attendu est absent de la banque.');const configuredPointsPerPhrase=Number(d?.points_par_phrase??3);const validPointsPerPhrase=Number.isFinite(configuredPointsPerPhrase)&&configuredPointsPerPhrase>0;const pointsPerPhrase=validPointsPerPhrase?configuredPointsPerPhrase:3;if(!validPointsPerPhrase)errors.push('Question '+(j+1)+' : le barème par phrase doit être un nombre positif.');if(Math.abs(Number(q.points)-phrases.length*pointsPerPhrase)>0.001)errors.push('Question '+(j+1)+' : le barème doit être de '+pointsPerPhrase+' point(s) par phrase.');}
   if(q.type==='mots_trous'&&q.manual_review)errors.push('Question '+(j+1)+' : les mots à trous avec banque sont corrigés automatiquement; désactivez la correction manuelle.');
   if(q.type==='mots_trous'){const d=q.mots_trous;const keys=(q.answer_key.phrases||[]) as MotsTrousAnswerKeyPhrase[];validateMotsTrousDefinition(d,keys).forEach(msg=>errors.push('Question '+(j+1)+' : '+msg));const configuredPointsPerPhrase=Number(d?.points_par_phrase??1);const validPointsPerPhrase=Number.isFinite(configuredPointsPerPhrase)&&configuredPointsPerPhrase>0;const pointsPerPhrase=validPointsPerPhrase?configuredPointsPerPhrase:1;if(!validPointsPerPhrase)errors.push('Question '+(j+1)+' : le barème par mot doit être un nombre positif.');if(d&&Math.abs(Number(q.points)-(d.phrases?.length||0)*pointsPerPhrase)>0.001)errors.push('Question '+(j+1)+' : le barème doit être de '+pointsPerPhrase+' point(s) par phrase.');}
   if(q.type==='expression_ecrite'&&q.manual_review===false)errors.push('Question '+(j+1)+' : une expression écrite est toujours corrigée manuellement.');
  });
 });
 const hasExpressionQuestion=exam.sections.some(section=>section.questions.some(isExpressionEcriteQuestion));
 if(hasExpressionQuestion&&Number(exam.expression_writing_max_points||0)>0)errors.push('Une question « expression_ecrite » est déjà incluse dans le barème : désactivez la note globale séparée d’expression écrite.');
 const total=getWrittenExamTotals(exam).raw;
 if(total<=0)errors.push('Le barème des questions doit être supérieur à zéro.');
 return errors;
}
export function applyWrittenExamOrder(sections:any[],manifest:WrittenOrderManifest):any[]{
 const byId=new Map(sections.map(s=>[s.id,s]));
 const sectionIds=manifest?.sections||sections.map(s=>s.id);
 return sectionIds.map(id=>byId.get(id)).filter(Boolean).map(section=>{
  const questionById=new Map((section.questions||[]).map((q:any)=>[q.id,q]));
  const ids=manifest?.questions?.[section.id]||Array.from(questionById.keys());
  return {...section,questions:ids.map((id:string)=>questionById.get(id)).filter(Boolean).map((q:any)=>{
   const optionsById=new Map((q.public_data?.options||[]).map((o:any)=>[o.id,o]));
   const optionIds=manifest?.options?.[q.id]||Array.from(optionsById.keys());
   const itemById=new Map((q.public_data?.items||[]).map((it:any)=>[it.id,it]));
   const itemIds=manifest?.items?.[q.id]||Array.from(itemById.keys());
   return {...q,options:optionIds.map((id:string)=>optionsById.get(id)).filter(Boolean),items:itemIds.map((id:string)=>itemById.get(id)).filter(Boolean)};
  })};
 });
}

export function groupWrittenExamIntegrityEvents(events:any[]=[]):Record<string,any[]>{
 return events.reduce((groups,event)=>{
  const attemptId=event?.attempt_id||event?.written_exam_attempts?.id;
  if(!attemptId)return groups;
  (groups[attemptId]??=[]).push(event);
  return groups;
 },{} as Record<string,any[]>);
}

const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function stripWrittenExamJsonComments(raw:string):string{
 const input=String(raw??'').replace(/^\uFEFF/,'');
 let withoutComments='';
 let inString=false;
 let escaped=false;
 for(let i=0;i<input.length;i++){
  const ch=input[i];
  const next=input[i+1];
  if(inString){
   withoutComments+=ch;
   if(escaped){escaped=false;}
   else if(ch==='\\'){escaped=true;}
   else if(ch==='"'){inString=false;}
   continue;
  }
  if(ch==='"'){
   inString=true;
   withoutComments+=ch;
   continue;
  }
  if(ch==='/'&&next==='/'){
   i+=2;
   while(i<input.length&&input[i]!=='\n')i++;
   if(i<input.length&&input[i]==='\n')withoutComments+='\n';
   continue;
  }
  if(ch==='/'&&next==='*'){
   i+=2;
   while(i<input.length&&!(input[i]==='*'&&input[i+1]==='/'))i++;
   i++;
   continue;
  }
  withoutComments+=ch;
 }
 let result='';
 inString=false;
 escaped=false;
 for(let i=0;i<withoutComments.length;i++){
  const ch=withoutComments[i];
  if(inString){
   result+=ch;
   if(escaped){escaped=false;}
   else if(ch==='\\'){escaped=true;}
   else if(ch==='"'){inString=false;}
   continue;
  }
  if(ch==='"'){
   inString=true;
   result+=ch;
   continue;
  }
  if(ch===','){
   let j=i+1;
   while(j<withoutComments.length&&/\s/.test(withoutComments[j]))j++;
   if(withoutComments[j]==='}'||withoutComments[j]===']')continue;
  }
  result+=ch;
 }
 return result;
}

export function parseWrittenExamImport(raw:string,defaults:WrittenExam,availableClassIds?:string[]):{exam:WrittenExam;removedClassIds:string[];sectionCount:number;questionCount:number;totalPoints:number}{
 const parsed=JSON.parse(stripWrittenExamJsonComments(raw));
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('La racine du fichier doit être un objet JSON.');
 if(!Array.isArray(parsed.sections))throw new Error('Le champ sections doit être un tableau.');
 const rawClassIds:string[]=Array.isArray(parsed.class_ids)?parsed.class_ids.filter((id:unknown):id is string=>typeof id==='string'&&id.trim().length>0).map((id:string)=>id.trim()):[];
 const allowedSet=availableClassIds&&availableClassIds.length>0?new Set(availableClassIds):null;
 const keptClassIds:string[]=[];
 const removedClassIds:string[]=[];
 for(const id of Array.from(new Set(rawClassIds))){
  const isValid=allowedSet?allowedSet.has(id):UUID_PATTERN.test(id);
  if(isValid)keptClassIds.push(id);
  else removedClassIds.push(id);
 }
 const sections:WrittenSection[]=parsed.sections.map((s:any)=>({
  ...s,
  id:typeof s?.id==='string'&&s.id.trim()?s.id.trim():makeId(),
  title:typeof s?.title==='string'?s.title:'',
  instructions:typeof s?.instructions==='string'?s.instructions:'',
  points:Number(s?.points)||0,
  shuffle:s?.shuffle!==false,
  questions:Array.isArray(s?.questions)?s.questions.map((q:any)=>({
   ...q,
   id:typeof q?.id==='string'&&q.id.trim()?q.id.trim():makeId(),
   ...(q?.type==='expression_ecrite'?{manual_review:true,answer_key:{},time_limit_seconds:Number(q.time_limit_seconds)||DEFAULT_WRITTEN_EXPRESSION_TIME_LIMIT_SECONDS}:{})
  })):[]
 }));
 const exam:WrittenExam={
  ...defaults,
  ...parsed,
  id:undefined,
  status:'draft',
  class_ids:keptClassIds,
  integrity_settings:{...defaults.integrity_settings,...(parsed.integrity_settings||{})},
  sections
 };
 const sectionCount=sections.length;
 const questionCount=sections.reduce((sum,s)=>sum+s.questions.length,0);
 const totalPoints=getWrittenExamTotals(exam).raw;
 return {exam,removedClassIds,sectionCount,questionCount,totalPoints};
}

