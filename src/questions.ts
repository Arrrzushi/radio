/** The questions, the two sides, and everything the host has ready to say about them. */

export type Lang = 'en-IN' | 'hi-IN';
/** One spoken line. `en` is the plain English under a Hindi caption. */
export type Line = { text: string; lang: Lang; en?: string };
export type Side = 'a' | 'b';
export const E = (text: string): Line => ({ text, lang: 'en-IN' });
export const H = (text: string, en: string): Line => ({ text, lang: 'hi-IN', en });
/** The same thought in both languages. The host picks the caller's one. */
export type Both = [en: Line, hi: Line];

export type Topic = { key: string; when: RegExp; say: Both };
export type Example = { name: string; place: string; side: Side; point: string; forWhom: string; quip: Line };
export type Question = {
  id: string;
  /** As written on the site, and as spoken. */
  ask: string; say: Both;
  /** The sign on each side, how it sounds inside a sentence, and the words that give it away. */
  sides: Record<Side, { sign: string; said: string; inHindi: string; words: RegExp }>;
  /** The first joke when a caller picks a side. */
  first: Record<Side, Both[]>;
  /** What the host argues when there is no earlier caller to borrow from. */
  push: Record<Side, Both>;
  topics: Topic[];
  /** Homework for the caller, by side. Must fit after "Your homework:" and after "Did you". */
  homework: Record<Side, { do: string; hindi: string }[]>;
  examples: Example[];
  idle: Line[];
};

const t = (key: string, when: RegExp, en: string, hi: string, gloss: string): Topic => ({ key, when, say: [E(en), H(hi, gloss)] });

/** Subjects that come up whatever the question is. A question's own topics are tried first. */
export const EVERYDAY: Topic[] = [
  t('parents', /\b(mother|mom|mum|mummy|maa|amma|mama|dad|daddy|father|papa|appa|parents?)\b|मम्मी|माँ|मां|पापा/iu, 'Ah, parents. They do not ask a question to get an answer. They ask to check that you are breathing.', 'मम्मी पापा सवाल जवाब के लिए नहीं पूछते। साँस चल रही है या नहीं, बस ये check करते हैं।', 'Parents do not ask a question to get an answer. They are only checking that you are breathing.'),
  t('grandma', /\b(grand(?:ma|mother|pa|father|parents?)|nan[ia]|dad[ia]|paati|ajji|granny)\b|नानी|दादी|नाना|दादा/iu, 'Never argue with a grandmother. She has been winning since before your parents met.', 'दादी नानी से बहस मत करना। वो तब से जीत रही हैं, जब आपके मम्मी पापा मिले भी नहीं थे।', 'Never argue with a grandmother. She has been winning since before your parents met.'),
  t('inlaws', /\b(in-?laws?|saas|sasural|sasur)\b|सास|ससुराल/iu, 'In laws! Careful. They also have the internet.', 'ससुराल! संभल के। Internet उनके पास भी है।', 'In laws! Careful. They also have the internet.'),
  t('spouse', /\b(husband|wife|spouse|partner|boyfriend|girlfriend|pati|patni|biwi)\b|पति|पत्नी|बीवी/iu, 'I will not come between a couple. I will only sit nearby and listen with great interest.', 'मियाँ बीवी के बीच में मैं नहीं आती। बस पास में बैठ के ध्यान से सुनती हूँ।', 'I never come between a couple. I only sit nearby and listen carefully.'),
  t('boss', /\b(boss|manager|office|meetings?|work|colleagues?|client|deadline|job|daftar)\b|ऑफिस|बॉस/iu, 'Office people. Eight hours together and still they send an email to the next chair.', 'Office वाले! आठ घंटे साथ बैठते हैं, फिर भी बगल वाली कुर्सी को email भेजते हैं।', 'Office people sit together for eight hours and still email the next chair.'),
  t('sibling', /\b(brother|sister|sibling|cousin|bhai|didi|behen)\b|भाई|बहन|दीदी/iu, 'Brothers and sisters are outside the law. That is why we have mothers.', 'भाई बहन पे कोई क़ानून नहीं चलता। इसीलिए तो मम्मी होती हैं।', 'No law applies to brothers and sisters. That is what mothers are for.'),
  t('roommate', /\b(room ?mates?|flat ?mates?|hostel|landlord|neighbou?rs?|padosi)\b|पड़ोसी/iu, 'People who live near you know too much. Feed them.', 'जो पास में रहते हैं, उन्हें सब पता होता है। उनको खिलाते रहो।', 'The people who live near you know everything. Keep feeding them.'),
  t('friend', /\b(friends?|dost|yaar|buddy|mates?|bff)\b|दोस्त/iu, 'A real friend is somebody who has seen you lose an argument with a vending machine.', 'असली दोस्त वो है, जिसने आपको आँटे की लाइन में लड़ते देखा हो।', 'A real friend has seen you fight in the queue for flour.'),
  t('manners', /\b(manners?|polite|impolite|respect\w*|tameez|sanskar|etiquette|courtesy|consent|permission)\b|तमीज़|इज़्ज़त/iu, 'Manners! Everybody has them. Mostly for other people.', 'तमीज़ सबके पास होती है। ज़्यादातर दूसरों के लिए।', 'Everybody has manners. Mostly for other people to follow.'),
  t('kids', /\b(kids?|child(?:ren)?|baby|toddler|son|daughter|bachch?[ae])\b|बच्च/iu, 'Children are honest people with sticky hands. I respect one of those things.', 'बच्चे सच बोलते हैं, और हाथ चिपचिपे रखते हैं। इज़्ज़त मैं एक ही चीज़ की करती हूँ।', 'Children tell the truth and keep their hands sticky. I respect one of those.'),
  t('food', /\b(food|lunch|dinner|eat(?:ing)?|cook(?:ing)?|biryani|chai|tea|coffee|khana|hungry)\b|खाना|चाय/iu, 'Now you are talking about food and I cannot be neutral.', 'अब बात खाने की आ गई, तो मैं neutral नहीं रह सकती।', 'Now it is about food, so I cannot stay neutral.'),
];

export const QUESTIONS: Question[] = [
  {
    id: 'ring',
    ask: 'Is it rude to phone someone without texting first?',
    say: [E('Is it rude to phone somebody without texting first?'), H('बिना text किए सीधा phone घुमा देना, बदतमीज़ी है या प्यार?', 'Ringing somebody without texting first. Is it rude, or is it lovely?')],
    sides: {
      a: { sign: 'It’s rude', said: 'rude', inHindi: 'बदतमीज़ी', words: /\b(rude|impolite|bad manners|badtameezi|galat|wrong|hate (?:it|when|calls|phone|people)|annoying|terrible|awful|horrible|intrusive|disrespectful|ambush|attack|crime|text first|message first|should text|must text|warn me|a warning|stressful|scary)\b|बदतमीज़|ग़लत|गलत|पहले (?:text|message|मैसेज)/iu },
      b: { sign: 'It’s lovely', said: 'lovely', inHindi: 'प्यार', words: /\b(lovely|nice|sweet|fine|okay|ok|good|great|normal|polite|love (?:it|when|calls|phone|getting)|like it|beautiful|wonderful|warm|personal|just call|just ring|sahi|pyaa?r|accha|achha|theek|allowed|acceptable|no problem)\b|प्यार|अच्छ|सही|ठीक/iu },
    },
    first: {
      a: [
        [E('Rude! And how did you reach me just now? By pigeon? You rang my kitchen without a text.'), H('बदतमीज़ी! और अभी मुझे कैसे मिलाया? कबूतर से? आपने भी तो बिना text के phone किया!', 'Rude! And how did you reach me just now? By pigeon? You also rang without a text.')],
        [E('Rude, says the person who has just phoned a stranger in the middle of her dal. I like your courage.'), H('बदतमीज़ी, ये वो बोल रहे हैं जिन्होंने अभी मेरी दाल के बीच में phone किया। हिम्मत अच्छी है।', 'Rude, says somebody who just phoned in the middle of my dal. I like the courage.')],
      ],
      b: [
        [E('Lovely! Spoken like somebody who has never been phoned in the bathroom.'), H('प्यार! लगता है आपको कभी bathroom में phone नहीं आया।', 'Lovely! Clearly nobody has ever phoned you in the bathroom.')],
        [E('Lovely! At last, a person with working ears. The rest of them are hiding under the table from their own ringtone.'), H('वाह! कोई तो मिला जिसके कान चलते हैं। बाक़ी सब अपनी ringtone से डर के मेज़ के नीचे बैठे हैं।', 'At last somebody with working ears. The rest are under the table, hiding from their ringtone.')],
      ],
    },
    push: {
      a: [E('But a text is also an interruption. It is only a coward about it. What do you say to that?'), H('पर text भी तो disturb ही करता है। बस डरपोक तरीक़े से। अब बोलो?', 'But a text also disturbs you. It is only a coward about it. Now what?')],
      b: [E('But your phone rings and their dinner goes cold. Who pays for the dinner?'), H('पर आपकी घंटी से उनका खाना ठंडा हो गया। उसका हिसाब कौन देगा?', 'But your ringing made their dinner go cold. Who pays for that?')],
    },
    topics: [
      t('spam', /\b(spam|scam\w*|loans?|credit card|insurance|telemarket\w*|sales ?(?:call|people|man)\w*|unknown number)\b|लोन/iu, 'It is the loan people who ruined it. Nobody has ever loved me as steadily as the credit card department.', 'ये loan वालों ने माहौल ख़राब किया है। Credit card वालों जितना प्यार मुझे किसी ने नहीं दिया।', 'The loan people ruined it. Nobody has loved me as steadily as the credit card department.'),
      t('panic', /\b(anxi\w+|panic\w*|scar(?:ed|y|es)|nervous|stress\w*|heart|ambush\w*|fear|afraid|terrif\w+|dar lag\w*|worr(?:y|ied))\b|डर|घबरा/iu, 'So the phone rings and your heart becomes a tabla. I understand. It is nearly always a cousin with a wedding date.', 'Phone बजा और दिल तबला बन गया। समझती हूँ। ज़्यादातर cousin होता है, शादी की date लेके।', 'The phone rings and your heart becomes a tabla. It is nearly always a cousin with a wedding date.'),
      t('died', /\b(died|dead|death|bad news|emergenc\w+|hospital|accident|something (?:is )?wrong)\b|मर गय|इमरजेंसी/iu, 'Everybody hears a ringtone and thinks somebody has died. Mostly somebody has bought a sofa.', 'घंटी बजी, सबको लगता है कोई गुज़र गया। असल में किसी ने sofa ख़रीदा होता है।', 'The phone rings and everybody thinks of a death. Really somebody has bought a sofa.'),
      t('sleep', /\b(sleep\w*|nap|asleep|midnight|early|7 ?am|at night|alarm|neend)\b|नींद|सो रह/iu, 'Never wake a sleeping person. I have seen a family split over a two o clock nap.', 'सोते हुए को कभी मत जगाओ। दोपहर की नींद पे मैंने ख़ानदान टूटते देखे हैं।', 'Never wake a sleeping person. I have seen families split over an afternoon nap.'),
      t('voice', /\b(voices?|hear(?:ing)?|sounds?|laugh\w*|tone|awaa?z)\b|आवाज़/iu, 'True. A text says ha ha. A voice tells you whether there was any ha in it.', 'सही बात। Text में हा हा लिखा होता है। आवाज़ बताती है कि हँसी आई भी थी या नहीं।', 'A text says ha ha. A voice tells you whether anybody really laughed.'),
      t('busy', /\b(busy|time|interrupt\w*|disturb\w*|middle of|doing something|schedule|calendar|convenient)\b|बिज़ी|व्यस्त|टाइम/iu, 'Busy! I am on live radio with a cooker on the gas, and I picked up.', 'Busy! मैं live radio पे हूँ, gas पे cooker है, फिर भी phone उठाया।', 'Busy! I am on live radio with a cooker on the gas, and I still picked up.'),
      t('texting', /\b(text\w*|whatsapp|messag\w*|typ(?:e|ing)|blue ticks?|seen|emojis?|reply|replies|dms?)\b/iu, 'People text, are you free, and then wait forty minutes. In forty minutes my dal has finished its education.', 'लोग text करते हैं, free हो क्या, फिर चालीस मिनट wait। उतने में मेरी दाल graduate हो जाती है।', 'People text to ask if you are free and wait forty minutes. My dal graduates in that time.'),
      t('old', /\b(generation|gen ?z|millennials?|old(?:er)?|young(?:er)?|days|landline|boomers?|zamaan\w*)\b|ज़माने/iu, 'In the old days the phone lived in the hall, under a lace cloth, and the whole street came to answer it.', 'पहले phone hall में रहता था, जाली वाले कपड़े के नीचे। पूरी गली उठाने आती थी।', 'The phone used to live in the hall under a lace cloth. The whole street came to answer it.'),
      t('door', /\b(door\w*|doorbell|knock\w*|house|visit\w*|ghar)\b|दरवाज़|घर/iu, 'In my building they ring the bell, and then they open the door themselves. A phone call is very shy next to that.', 'मेरी building में लोग घंटी बजाते हैं, और फिर दरवाज़ा ख़ुद खोल लेते हैं।', 'In my building they ring the bell and then open the door themselves.'),
      t('love', /\b(miss(?:ed|ing)?|care[sd]?|caring|lonely|connect\w*|close|thinking of|surprise\w*|pyaar)\b|याद|अकेल/iu, 'That is sweet. Now I have to pretend it is the onions.', 'ये तो प्यारी बात है। अब मुझे प्याज़ का बहाना बनाना पड़ेगा।', 'That is sweet. Now I will have to blame the onions.'),
      t('shy', /\b(introvert\w*|shy|alone|quiet|peace|awkward|social)\b/iu, 'Quiet people! My favourite. You leave more room for me.', 'चुप रहने वाले लोग मुझे बहुत पसंद हैं। मेरे लिए जगह बचती है।', 'I love quiet people. They leave more room for me.'),
      t('rider', /\b(deliver\w*|courier|cab|uber|ola|driver|otp|parcel|package)\b/iu, 'The delivery person has special permission. For a biryani I would pick up in the middle of my own wedding.', 'Delivery वाले को सब माफ़ है। Biryani के लिए मैं अपनी शादी के बीच में भी phone उठा लूँ।', 'Delivery people are forgiven everything. For a biryani I would answer during my own wedding.'),
    ],
    homework: {
      a: [{ do: 'ring one person without texting them first', hindi: 'किसी एक को बिना text किए phone करना' }, { do: 'pick up the next call before the third ring', hindi: 'अगला phone तीसरी घंटी से पहले उठाना' }, { do: 'ring the person who always rings you', hindi: 'जो हमेशा आपको phone करते हैं, उनको phone करना' }],
      b: [{ do: 'text first, one time, and see whether the sky falls', hindi: 'एक बार पहले text करके देखना, आसमान गिरता है क्या' }, { do: 'ring somebody you have not spoken to this year', hindi: 'जिससे इस साल बात नहीं हुई, उसको phone करना' }, { do: 'ring your oldest friend and ask what they ate', hindi: 'सबसे पुराने दोस्त को phone करके पूछना, खाना खाया?' }],
    },
    examples: [
      { name: 'Dolly', place: 'Nagpur', side: 'a', point: 'my phone is a torch with a map, it is not a doorbell', forWhom: 'her cousin Pappu', quip: E('A torch with a map. Dolly, that is not a phone, that is a camping trip.') },
      { name: 'Kwame', place: 'Accra', side: 'b', point: 'if I text you first you will have time to invent an excuse', forWhom: 'his football group', quip: E('Kwame understands people. I am a little afraid of Kwame.') },
      { name: 'Revathi', place: 'Chennai', side: 'b', point: 'my daughter’s voice tells me more in one hello than forty messages', forWhom: 'her daughter in Leeds', quip: E('One hello. Any mother can do a full medical report from one hello.') },
      { name: 'Tom', place: 'Leeds', side: 'a', point: 'I watch it ring until it stops, and then I text them, what’s up', forWhom: 'everybody who has ever rung him', quip: H('Tom बेटा, phone को देखते रहते हो? वो TV नहीं है!', 'Tom, dear, you sit and watch the phone? It is not a television!') },
      { name: 'Bittu', place: 'Ludhiana', side: 'b', point: 'I ring from below the building, because the bell is broken', forWhom: 'the electrician', quip: E('Bittu, it has been broken since March. This is now a tradition.') },
      { name: 'Ines', place: 'Lisbon', side: 'a', point: 'nobody should hear my voice before ten in the morning', forWhom: 'her landlord', quip: E('Before ten I am also not a person. I am a rumour in a nightie.') },
    ],
    idle: [
      E('Somebody is looking at this page right now and thinking, I should ring. And then thinking, but I did not text first. That, my dear, is the whole programme.'),
      H('मेरा तो सीधा हिसाब है। Phone बजे, तो उठाओ। गाली देनी है, तो उठा के दो।', 'My rule is simple. If it rings, pick it up. If you want to be rude, pick it up and be rude.'),
      E('My phone plan gives me unlimited minutes. My sister took that as a challenge.'),
    ],
  },
  {
    id: 'samosa',
    ask: 'One samosa is left on the plate. Do you take it?',
    say: [E('There is one samosa left on the plate. Everybody is looking at it. Do you take it, or leave it?'), H('Plate में आख़िरी समोसा बचा है। सब देख रहे हैं। उठा लोगे, या छोड़ दोगे?', 'One last samosa on the plate. Everybody is looking. Do you take it or leave it?')],
    sides: {
      a: { sign: 'Take it', said: 'take it', inHindi: 'उठा लो', words: /\b(take|taking|took|eat it|ate it|grab\w*|mine|finish\w*|have it|yes|of course|no shame|utha|kha (?:lo|lunga|lungi|leta|leti)|le (?:lo|lunga|lungi))\b|उठा|खा (?:लो|लूँ|लेत)|मेरा/iu },
      b: { sign: 'Leave it', said: 'leave it', inHindi: 'छोड़ दो', words: /\b(leave|leaving|left it|offer\w*|ask (?:first|everyone|others|around)|share|sharing|wait|chhod\w*|chod d\w*|give it|someone else|polite)\b|छोड़|बाँट|पूछ/iu },
    },
    first: {
      a: [
        [E('Take it! No trial, no witnesses. I hope at least you looked at the ceiling while your hand was moving.'), H('उठा लो! ना मुक़दमा, ना गवाह। कम से कम हाथ बढ़ाते वक़्त छत की तरफ़ तो देखा होगा।', 'Take it! No trial, no witnesses. I hope you at least looked at the ceiling.')],
        [E('Take it! A person of action. Countries have been built by worse people than you.'), H('उठा लो! काम के आदमी लगते हो। ऐसे लोगों ने देश बनाए हैं।', 'Take it! A person of action. Such people have built countries.')],
      ],
      b: [
        [E('Leave it! And then you go home and think about it for nine years.'), H('छोड़ दो! और फिर घर जाके नौ साल तक उसी के बारे में सोचो।', 'Leave it! And then go home and think about it for nine years.')],
        [E('Leave it, very noble. Meanwhile the samosa is getting cold and your uncle has no such principles.'), H('छोड़ दो, बड़े महान हो। तब तक चाचा जी बिना सोचे खा जाएँगे।', 'Very noble. Meanwhile your uncle will eat it without thinking twice.')],
      ],
    },
    push: {
      a: [E('But somebody at that table had only one. You had three. I counted. What do you say?'), H('पर वहाँ किसी को एक ही मिला था। आपके तीन हो गए। मैंने गिने हैं। अब बोलो?', 'But somebody there got only one. You had three. I counted. Now what?')],
      b: [E('But if everybody is polite, the samosa dies alone. Is that what you want?'), H('पर सब शरीफ़ बने रहे, तो समोसा अकेला मर जाएगा। यही चाहते हो?', 'But if everybody stays polite, the samosa dies alone. Is that what you want?')],
    },
    topics: [
      t('cold', /\b(cold|waste\w*|thrown?|bin|stale|soggy|thand\w*)\b|ठंडा|बर्बाद/iu, 'Waste is a sin. And a cold samosa is a wallet made of potato.', 'खाना बर्बाद करना पाप है। और ठंडा समोसा, आलू का बटुआ है।', 'Wasting food is a sin. A cold samosa is a wallet made of potato.'),
      t('half', /\b(half|halves|split|divide\w*|piece|cut it|aadha)\b|आधा/iu, 'Half! Have you ever cut a samosa in half? It is not sharing, it is an accident.', 'आधा? समोसा आधा काटा है कभी? वो बाँटना नहीं, accident है।', 'Half? Have you ever cut a samosa in half? That is not sharing, it is an accident.'),
      t('shame', /\b(shame\w*|sharam|guilt\w*|judg\w+|embarrass\w*|star(?:e|ing)|looking|greedy|selfish|pig)\b|शर्म|लालच/iu, 'Shame is a short feeling. A samosa is also short, but you can taste it.', 'शर्म दो मिनट की होती है। समोसा भी दो मिनट का, पर स्वाद तो आता है।', 'Shame lasts two minutes. So does a samosa, but a samosa has taste.'),
      t('guest', /\b(guests?|hosts?|mehmaan|visitors?|party|wedding|shaadi)\b|मेहमान|शादी/iu, 'A guest must refuse three times. On the fourth it is not greed, it is culture.', 'मेहमान तीन बार मना करे। चौथी बार लालच नहीं, संस्कृति है।', 'A guest must refuse three times. The fourth time is not greed, it is culture.'),
      t('chutney', /\b(chutney|ketchup|sauce|imli|mint)\b|चटनी/iu, 'You brought up chutney. Now this is a serious programme.', 'आपने चटनी की बात छेड़ दी। अब ये serious programme है।', 'You brought up chutney. Now this is a serious programme.'),
      t('diet', /\b(diet\w*|calories|fat|gym|health\w*|oil\w*|weight)\b/iu, 'Calories are only counted if somebody sees you. Ask any uncle behind a fridge door.', 'Calorie तभी गिनी जाती है जब कोई देख ले। Fridge के पीछे वाले चाचा से पूछो।', 'Calories only count if somebody sees. Ask any uncle behind a fridge door.'),
      t('hunger', /\b(hungry|starv\w*|bhook\w*|stomach|pet)\b|भूख/iu, 'Hunger is the only honest vote. The rest is committee work.', 'भूख ही सच्चा vote है। बाक़ी सब meeting है।', 'Hunger is the only honest vote. The rest is a meeting.'),
      t('fast', /\b(fast\w*|quick\w*|first|race|slow|speed|jaldi)\b|जल्दी/iu, 'So it is a race! Nobody told the grandparents. That is how you won.', 'मतलब race है! दादा जी को बताया ही नहीं, इसीलिए जीत गए।', 'So it is a race! Nobody told grandfather. That is how you won.'),
    ],
    homework: {
      a: [{ do: 'offer the last piece to somebody, and mean it', hindi: 'आख़िरी वाला किसी और को देना, और दिल से देना' }, { do: 'ask who has had only one, before you move your hand', hindi: 'हाथ बढ़ाने से पहले पूछना, किसको एक ही मिला' }],
      b: [{ do: 'take the last piece of something, slowly, with eye contact', hindi: 'आख़िरी piece उठाना, आराम से, आँखों में देख के' }, { do: 'say the words, I will have it, out loud, at a table', hindi: 'सबके सामने बोलना, ये मैं खाऊँगा' }],
    },
    examples: [
      { name: 'Farhan', place: 'Lucknow', side: 'b', point: 'I push the plate toward you, you push it toward me, this is how friendships last', forWhom: 'his whole mohalla', quip: E('In Lucknow that samosa has travelled eleven kilometres and nobody has eaten.') },
      { name: 'Priscilla', place: 'Nairobi', side: 'a', point: 'if you wanted it you would not be discussing it', forWhom: 'her brothers', quip: E('Priscilla does not need a radio show. Priscilla needs a parliament.') },
      { name: 'Gopal', place: 'Indore', side: 'a', point: 'I ate it, I am telling you now, I have no regret', forWhom: 'the empty plate', quip: H('गोपाल जी, ये radio है, पुलिस थाना नहीं। पर thank you।', 'Gopal, this is a radio show, not a police station. But thank you.') },
      { name: 'Hannah', place: 'Dublin', side: 'b', point: 'you leave it and then everybody leaves it and then it is there for a week', forWhom: 'the office kitchen', quip: E('A week! Hannah, that is not a samosa now, that is a colleague.') },
      { name: 'Sanjana', place: 'Pune', side: 'a', point: 'my grandmother is watching, and leaving food makes her cry', forWhom: 'her grandmother', quip: E('So you ate it for her. Sanjana, you should be a lawyer.') },
      { name: 'Mateo', place: 'Bogotá', side: 'b', point: 'the last one belongs to whoever cooked', forWhom: 'his mother', quip: E('Mateo, come here. Sit down. You are the only decent one in this whole programme.') },
    ],
    idle: [
      E('The last samosa is never really the last samosa. There is one more in the kitchen, behind the flour, and only I know about it.'),
      H('समोसा पूछ के नहीं आता। तो पूछ के जाएगा क्यों?', 'A samosa does not ask before it arrives. So why should it ask before it goes?'),
      E('My committee once discussed this for three hours. By the end of it there was no samosa and also no committee.'),
    ],
  },
  {
    id: 'late',
    ask: 'You say “five minutes away” and you are still at home. Lie or manners?',
    say: [E('You say, five minutes away. You are still at home, looking for a sock. Is that a lie, or is that manners?'), H('आप बोलते हो, बस पाँच मिनट में पहुँचा। और अभी घर पे मोज़ा ढूँढ रहे हो। ये झूठ है, या तमीज़?', 'You say you will be there in five minutes, and you are at home looking for a sock. Is it a lie, or manners?')],
    sides: {
      a: { sign: 'It’s a lie', said: 'a lie', inHindi: 'झूठ', words: /\b((?<!white |harmless |small |little )(?:lie|lies)|lying|liars?|dishonest|jhoo?th|wrong|rude|bad|cheating|fraud|unacceptable|disrespectful|tell the truth|be honest|truth)\b|झूठ|ग़लत|गलत/iu },
      b: { sign: 'It’s manners', said: 'manners', inHindi: 'तमीज़', words: /\b(manners?|polite|kind(?:ness)?|fine|okay|ok|normal|culture|tradition|hope|optimis\w+|tameez|courtesy|nice|harmless|accha|theek|sahi|everyone does|white lie|sweet)\b|तमीज़|ठीक|सही/iu },
    },
    first: {
      a: [
        [E('A lie! Good. And you, of course, have never once said, I am just parking, from the shower.'), H('झूठ! अच्छा। और आपने तो कभी नहाते हुए नहीं बोला, बस parking कर रहा हूँ।', 'A lie! And of course you have never said, just parking, from the shower.')],
        [E('A lie, says this saint. Everybody stand up, we have a person who arrives on time.'), H('झूठ! सब खड़े हो जाओ, आज एक time पे पहुँचने वाले इंसान आए हैं।', 'A lie! Everybody stand up, we have a person who arrives on time.')],
      ],
      b: [
        [E('Manners! I agree. Five minutes is not a time, it is a feeling.'), H('तमीज़! सही बात। पाँच मिनट time नहीं है, एक एहसास है।', 'Manners! Quite right. Five minutes is not a time, it is a feeling.')],
        [E('Manners! So at your place even the lies wear a clean shirt. Very good.'), H('तमीज़! मतलब आपके यहाँ झूठ भी इस्त्री करके बोला जाता है। बढ़िया।', 'Manners! So at your place even the lies are ironed. Very good.')],
      ],
    },
    push: {
      a: [E('But the truth is, I have not left yet, and I have also lost one shoe. Who wants to hear that?'), H('पर सच ये है कि निकले ही नहीं, और एक जूता भी खो गया है। ये कौन सुनना चाहता है?', 'But the truth is you have not left and you have lost a shoe. Who wants to hear that?')],
      b: [E('But your friend is standing in the sun and their ice cream has become a soup. What do you say to the soup?'), H('पर दोस्त धूप में खड़ा है, ice cream का soup बन गया। उस soup को क्या बोलोगे?', 'But your friend is standing in the sun and the ice cream has become soup. What will you tell the soup?')],
    },
    topics: [
      t('traffic', /\b(traffic|jam|roads?|signal|metro|bus|train|parking|bangalore|cab)\b|ट्रैफिक|जाम/iu, 'Traffic! The only excuse in the world that is always true and never the reason.', 'Traffic! दुनिया का इकलौता बहाना जो हमेशा सच होता है, और कभी वजह नहीं होता।', 'Traffic is the only excuse that is always true and never the reason.'),
      t('location', /\b(live location|location|gps|maps?|track\w*|share my)\b/iu, 'Live location has ended more friendships than money.', 'Live location ने पैसे से ज़्यादा दोस्तियाँ तोड़ी हैं।', 'Live location has ended more friendships than money.'),
      t('hurt', /\b(feelings?|hurt|angry|upset|fight|gussa|sad|worry|worried)\b|ग़ुस्सा|गुस्सा/iu, 'So you lie to keep the peace. The United Nations works in the same way.', 'मतलब शांति के लिए झूठ बोलते हो। United Nations भी ऐसे ही चलता है।', 'So you lie to keep the peace. The United Nations works the same way.'),
      t('wait', /\b(wait\w*|stand\w*|hour|hours|minutes|late|on time|punctual\w*|clock|early)\b|इंतज़ार|लेट/iu, 'I have waited for people so long that I have forgiven them, forgotten them, and then they came.', 'मैंने इतना इंतज़ार किया है कि माफ़ भी कर दिया, भूल भी गई, और फिर वो आ गए।', 'I have waited so long that I forgave them, forgot them, and then they came.'),
      t('trust', /\b(trust|honest\w*|truth|respect|believe|promise)\b|सच|भरोसा/iu, 'Trust! I trusted a plumber in 2019. He is five minutes away.', 'भरोसा! 2019 में एक plumber पे किया था। वो पाँच मिनट में पहुँच रहा है।', 'Trust! I trusted a plumber in 2019. He is still five minutes away.'),
      t('shower', /\b(shower\w*|bath\w*|dress\w*|getting ready|clothes|hair|shoes?|socks?|makeup|bed)\b|नहा|तैयार/iu, 'And your hair was wet when you said it. I can hear wet hair on a phone.', 'और बोलते वक़्त बाल गीले थे। मुझे phone पे गीले बाल सुनाई देते हैं।', 'And your hair was wet when you said it. I can hear wet hair on a phone.'),
      t('everyone', /\b(everyone|everybody|all of us|whole|india|indians?|culture|sab)\b|सब|हम लोग/iu, 'If everybody does it, it is not a lie, it is a time zone.', 'जब सब करते हैं, तो वो झूठ नहीं, time zone है।', 'If everybody does it, it is not a lie. It is a time zone.'),
    ],
    homework: {
      a: [{ do: 'arrive somewhere early and tell nobody', hindi: 'कहीं time से पहले पहुँचना, और किसी को बताना नहीं' }, { do: 'forgive one late person before they explain', hindi: 'किसी एक लेट आने वाले को, बहाने से पहले माफ़ करना' }],
      b: [{ do: 'tell the truth one time, and say, I have not left yet', hindi: 'एक बार सच बोलना, कि अभी निकले नहीं हैं' }, { do: 'leave the house when you say you have left it', hindi: 'जब बोलो निकल गए, तब सच में निकलना' }],
    },
    examples: [
      { name: 'Harpreet', place: 'Amritsar', side: 'b', point: 'five minutes means I have started thinking about my shoes', forWhom: 'his wife, who is in the car', quip: E('Harpreet, she can hear you. She is in the car. The radio is also in the car.') },
      { name: 'Lena', place: 'Hamburg', side: 'a', point: 'if you say five I will start the pasta', forWhom: 'the pasta', quip: E('Lena, in your country I would last one afternoon.') },
      { name: 'Anjum', place: 'Srinagar', side: 'b', point: 'I am not lying, I am telling you my dream', forWhom: 'his tailor', quip: H('अंजुम जी, सपना सुंदर है। पर दर्ज़ी इंतज़ार कर रहा है।', 'Anjum, it is a beautiful dream. But the tailor is waiting.') },
      { name: 'Chidi', place: 'Lagos', side: 'a', point: 'my brother has been five minutes away since Tuesday', forWhom: 'his brother, if he is alive', quip: E('Since Tuesday! Chidi, at this point he is not late, he has moved.') },
      { name: 'Nalini', place: 'Kochi', side: 'a', point: 'just say you are in bed and I will also stay in bed', forWhom: 'her best friend', quip: E('That is not an argument, that is the most beautiful friendship I have ever heard.') },
      { name: 'Owen', place: 'Cardiff', side: 'b', point: 'telling people you are late is also a way of being late', forWhom: 'himself', quip: E('I have thought about that sentence for an hour and I had to sit down.') },
    ],
    idle: [
      E('The time in my kitchen is correct. The time in everybody else’s kitchen is a suggestion.'),
      H('बस पाँच मिनट। मैं यही तीन शब्द सुन सुन के बड़ी हुई हूँ।', 'Just five minutes. I was brought up on those words.'),
      E('A plumber told me, five minutes. I have since learned to swim.'),
    ],
  },
];

/** Between calls, whatever the question is. */
export const KITCHEN: Line[] = [
  E('Society notice. Whoever is drying chillies on the roof of B wing, the pigeons have become very confident.'),
  E('I want to thank the router in my kitchen. It sits between the pickles and the good biscuits, and without it there is no programme.'),
  E('Somebody asked me, are you real? I am an AI. I have never eaten a mango, and still I know which mango is best. It is the one you forgot to bring.'),
  H('एक मिनट, दाल देख लूँ। हाँ, बोल रही है कि अभी टाइम लगेगा।', 'One minute, let me check the dal. Yes, it says it needs more time.'),
  E('Traffic news. There is traffic.'),
  E('Lost and found. One blue umbrella. One steel tiffin lid, no tiffin. If you have the tiffin and no lid, please ring me. This is a love story.'),
  E('Weather. Please look out of a window. If there is no window, it is an office.'),
  E('Reminder, the lift is for eight people. Not eight people and a fridge.'),
  H('चप्पल चोर सुन लो। बाएँ पैर की ले गए हो, दाएँ पैर की यहीं है। सोच लो किसका नुक़सान है।', 'To the slipper thief. You took the left one. The right one is here. Think about who has lost more.'),
  E('Three whistles and you are done. This is true of dal and it is true of callers. Nobody has ever been burnt, only a little soft.'),
  E('If you are shy, ring and say only your name and one word. I will do the rest. I have never in my life run out of rest.'),
  E('To the person practising the harmonium at six in the morning. We have all heard it. We have all learned it. Please start the second song.'),
  H('Call करो, मज़ा आएगा। नहीं आया, तो भी बोल देना कि आया।', 'Ring me, it will be fun. And if it was not fun, please say that it was.'),
];
export const INVITES: Line[] = [
  E('The line is open. Press the big button. I pick up on the first ring, I have no life.'),
  E('Ring me. You get three whistles of the cooker, then you are free to go.'),
  H('Line खाली है। मैं भी खाली हूँ। Phone करो।', 'The line is free. I am also free. Ring me.'),
  E('One caller, one side, one reason. It takes a minute or two, and your side moves up by one.'),
];

const dayNumber = (zone: string, at: number) => Math.floor(Date.parse(`${new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at)}T00:00:00Z`) / 86_400_000);
export function questionOfTheDay(order: string[], zone: string, at = Date.now()): Question {
  const list = order.map((id) => QUESTIONS.find((q) => q.id === id)).filter((q): q is Question => !!q);
  if (!list.length) throw new Error('show.config.ts has no question that exists in src/questions.ts');
  return list[dayNumber(zone, at) % list.length];
}
