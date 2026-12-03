import type { Level } from './levels'

// Unit 1 Travel：在美国旅行一定用得到的词和对话。每个词的第一句例句一定含这个词本身（挖空题用）
export const UNIT1: Level[] = [
  {
    id: 'u1-1',
    unit: 1,
    n: 1,
    title: 'At the Airport',
    zh: '机场',
    scene: '在机场报到、托运行李、选座位、找登机口，班机还延误了',
    words: [
      {
        text: 'boarding pass',
        zh: '登机牌',
        traps: { zh: ['登机口', '护照', '通行证'], en: ['boarding gate', 'passport', 'board game'] },
        examples: [
          { en: 'Please have your boarding pass and ID ready.', zh: '请准备好你的登机牌和证件。' },
          { en: 'You can show the boarding pass on your phone.', zh: '你可以出示手机上的登机牌。' },
        ],
      },
      {
        text: 'aisle seat',
        zh: '靠过道的座位',
        traps: { zh: ['靠窗的座位', '中间的座位', '紧急出口旁的座位'], en: ['window seat', 'middle seat', 'isle seat'] },
        examples: [
          { en: 'I always ask for an aisle seat on long flights.', zh: '坐长途飞机时我总是要靠过道的座位。' },
          { en: 'Is there an aisle seat near the front?', zh: '前面有靠过道的座位吗？' },
        ],
      },
      {
        text: 'carry-on',
        zh: '随身行李',
        traps: { zh: ['托运行李', '行李推车', '行李超重费'], en: ['checked bag', 'carry out', 'luggage cart'] },
        examples: [
          { en: 'You can bring one carry-on and one small bag.', zh: '你可以带一件随身行李和一个小包。' },
          { en: 'My laptop is in my carry-on.', zh: '我的笔记本电脑在随身行李里。' },
        ],
      },
      {
        text: 'layover',
        zh: '中途转机停留',
        traps: { zh: ['在饭店过夜', '躺下休息', '班机延误'], en: ['leftover', 'layout', 'lay off'] },
        examples: [
          { en: 'We have a two-hour layover in Chicago.', zh: '我们在芝加哥转机，要停留两个小时。' },
          { en: 'I slept at the airport during my long layover.', zh: '转机等很久的时候，我在机场睡觉。' },
        ],
      },
      {
        text: 'delayed',
        zh: '延误的',
        traps: { zh: ['取消的', '提前的', '已经起飞的'], en: ['canceled', 'delivered', 'relayed'] },
        examples: [
          { en: 'Our flight was delayed because of the snow.', zh: '我们的班机因为下雪延误了。' },
          { en: 'The train is delayed by twenty minutes.', zh: '火车晚了二十分钟。' },
        ],
      },
      {
        text: 'baggage claim',
        zh: '行李提取处',
        traps: { zh: ['行李寄存处', '托运行李的柜台', '行李索赔单'], en: ['check-in counter', 'luggage storage', 'lost and found'] },
        examples: [
          { en: "Let's meet at baggage claim after we land.", zh: '我们降落后在行李提取处见。' },
          { en: 'Baggage claim is on the first floor.', zh: '行李提取处在一楼。' },
        ],
      },
    ],
    questions: [
      {
        en: 'Hi there! Where are you flying to today?',
        zh: '你好！你今天要飞去哪里？',
        pattern: 'any',
        answers: ["I'm flying to Los Angeles to visit a friend.", "I'm going to New York for a business trip."],
      },
      {
        en: 'Would you like a window seat or an aisle seat? Why?',
        zh: '你想要靠窗还是靠过道的座位？为什么？',
        pattern: 'any',
        answers: ['An aisle seat, please. I like to get up and walk around.', "I'd like a window seat because I love looking outside."],
      },
      {
        en: 'Do you have any bags to check, or just a carry-on?',
        zh: '你有要托运的行李吗，还是只有随身行李？',
        pattern: 'any',
        answers: ["Just a carry-on. I'm only staying for three days.", 'I have one bag to check and a small carry-on.'],
      },
      {
        en: 'Have you ever missed a flight or had a really long layover? What happened?',
        zh: '你有没有错过班机，或是转机等了很久？发生了什么事？',
        pattern: 'past',
        answers: [
          'Yes, I once had a ten-hour layover in Dubai. I slept at the airport.',
          'I missed a flight last year because the traffic was terrible.',
          'No, but my flight was delayed for six hours once, so I waited at the gate.',
        ],
      },
      {
        en: 'If your flight were delayed for five hours, what would you do?',
        zh: '如果你的班机延误五个小时，你会怎么做？',
        pattern: 'if',
        answers: ['I would find a quiet place, eat something and watch a movie.', 'I would ask the airline for a meal voucher and call my hotel.'],
      },
    ],
  },
  {
    id: 'u1-2',
    unit: 1,
    n: 2,
    title: 'At the Hotel',
    zh: '酒店',
    scene: '入住酒店、跟前台要东西、房间出了问题、退房',
    words: [
      {
        text: 'front desk',
        zh: '前台',
        traps: { zh: ['大门口', '书桌', '大厅'], en: ['front door', 'lobby', 'desk lamp'] },
        examples: [
          { en: 'If you need anything, just call the front desk.', zh: '需要什么的话，打电话给前台就好。' },
          { en: 'I left my key at the front desk.', zh: '我把钥匙放在前台了。' },
        ],
      },
      {
        text: 'reservation',
        zh: '预订',
        traps: { zh: ['取消订房', '押金', '确认信'], en: ['preservation', 'confirmation', 'registration'] },
        examples: [
          { en: 'I have a reservation under the name Chen.', zh: '我用陈这个名字预订了。' },
          { en: 'Do I need to make a reservation for dinner?', zh: '晚餐需要先预订吗？' },
        ],
      },
      {
        text: 'check out',
        zh: '退房',
        traps: { zh: ['入住', '延长住宿', '换房间'], en: ['check in', 'check up', 'stay over'] },
        examples: [
          { en: 'What time do we need to check out?', zh: '我们几点要退房？' },
          { en: 'You can leave your bags here after you check out.', zh: '退房以后可以把行李放在这里。' },
        ],
      },
      {
        text: 'complimentary',
        zh: '免费赠送的',
        traps: { zh: ['互补的', '要另外付钱的', '完整的'], en: ['complementary', 'compulsory', 'complicated'] },
        examples: [
          { en: 'Breakfast is complimentary for all guests.', zh: '所有住客都有免费早餐。' },
          { en: 'There are complimentary snacks in the lobby.', zh: '大厅有免费的点心。' },
        ],
      },
      {
        text: 'wake-up call',
        zh: '叫醒服务',
        traps: { zh: ['闹钟', '早餐券', '客房服务'], en: ['alarm clock', 'room service', 'bedtime'] },
        examples: [
          { en: 'Can I get a wake-up call at six tomorrow?', zh: '明天六点可以叫醒我吗？' },
          { en: "The wake-up call didn't come, so I almost missed my flight.", zh: '叫醒电话没有来，我差点错过班机。' },
        ],
      },
      {
        text: 'air conditioning',
        zh: '空调',
        traps: { zh: ['暖气', '空气净化器', '电风扇'], en: ['heater', 'air freshener', 'electric fan'] },
        examples: [
          { en: "The air conditioning in my room isn't working.", zh: '我房间的空调坏了。' },
          { en: 'Could you turn down the air conditioning? It is really cold.', zh: '可以把空调调小一点吗？真的很冷。' },
        ],
      },
      {
        text: 'out of order',
        zh: '坏了、故障',
        traps: { zh: ['缺货', '暂停营业', '没电了'], en: ['out of stock', 'out of the way', 'in order'] },
        examples: [
          { en: 'The elevator is out of order, so we took the stairs.', zh: '电梯坏了，所以我们走楼梯。' },
          { en: 'Sorry, this machine is out of order.', zh: '抱歉，这台机器故障了。' },
        ],
      },
    ],
    questions: [
      {
        en: 'Welcome! Do you have a reservation with us?',
        zh: '欢迎！你有在我们这里预订吗？',
        pattern: 'any',
        answers: ['Yes, I have a reservation under the name Chen.', 'Yes, I booked a double room for three nights.'],
      },
      {
        en: 'Is there anything else you need for your room?',
        zh: '你的房间还需要什么吗？',
        pattern: 'any',
        answers: ['Could I get some extra towels, please?', 'Yes, can I have a wake-up call at seven tomorrow?'],
      },
      {
        en: 'Tell me about the best or worst hotel you have ever stayed in. What happened?',
        zh: '说说你住过最好或最差的酒店。发生了什么事？',
        pattern: 'past',
        answers: [
          "The worst one was in Bangkok. The air conditioning was out of order, so I couldn't sleep.",
          'The best hotel I stayed in was in Japan. The staff were very kind and breakfast was complimentary.',
        ],
      },
      {
        en: 'If the air conditioning in your room were out of order, what would you say to the front desk?',
        zh: '如果你房间的空调坏了，你会跟前台说什么？',
        pattern: 'if',
        answers: ["I would tell them the air conditioning isn't working and ask for another room.", 'I would call the front desk and ask them to send someone to fix it.'],
      },
      {
        en: 'What time are you planning to check out tomorrow?',
        zh: '你明天打算几点退房？',
        pattern: 'any',
        answers: ["I'm planning to check out around ten.", 'I need to check out early because my flight is at nine.'],
      },
    ],
  },
  {
    id: 'u1-3',
    unit: 1,
    n: 3,
    title: 'Eating Out',
    zh: '外出吃饭',
    scene: '在餐厅点餐、说自己过敏、请服务员推荐、买单、给小费',
    words: [
      {
        text: 'appetizer',
        zh: '开胃菜',
        traps: { zh: ['甜点', '主菜', '胃口'], en: ['dessert', 'main course', 'appetite'] },
        examples: [
          { en: "Let's share an appetizer first.", zh: '我们先分一份开胃菜吧。' },
          { en: 'The fried calamari is a popular appetizer here.', zh: '炸鱿鱼是这里很受欢迎的开胃菜。' },
        ],
      },
      {
        text: 'side dish',
        zh: '配菜',
        traps: { zh: ['主菜', '旁边那桌的菜', '酱料'], en: ['main dish', 'sauce', 'side door'] },
        examples: [
          { en: 'The steak comes with one side dish.', zh: '牛排附一份配菜。' },
          { en: 'Can I get fries as my side?', zh: '我的配菜可以换成薯条吗？' },
        ],
      },
      {
        text: 'allergic',
        zh: '过敏的',
        traps: { zh: ['过期的', '精力充沛的', '饿了的'], en: ['energetic', 'expired', 'alert'] },
        examples: [
          { en: "I'm allergic to peanuts.", zh: '我对花生过敏。' },
          { en: 'Is anyone at the table allergic to shellfish?', zh: '这桌有人对贝类过敏吗？' },
        ],
      },
      {
        text: 'server',
        zh: '服务员',
        traps: { zh: ['厨师', '收银员', '经理'], en: ['chef', 'cashier', 'service'] },
        examples: [
          { en: 'Our server was really friendly.', zh: '我们的服务员很亲切。' },
          { en: 'Let me ask the server for some water.', zh: '我跟服务员要点水。' },
        ],
      },
      {
        text: 'check',
        zh: '（餐厅的）账单',
        traps: { zh: ['收据', '菜单', '零钱'], en: ['receipt', 'menu', 'change'] },
        examples: [
          { en: 'Could we get the check, please?', zh: '可以给我们账单吗？' },
          { en: 'Dinner is on me. I will pay the check.', zh: '晚餐我请，账单我来付。' },
        ],
      },
      {
        text: 'tip',
        zh: '小费',
        traps: { zh: ['税金', '服务费', '找的零钱'], en: ['tax', 'service charge', 'change'] },
        examples: [
          { en: 'We left a twenty percent tip.', zh: '我们留了两成的小费。' },
          { en: 'Is the tip included in the bill?', zh: '小费已经算在账单里了吗？' },
        ],
      },
      {
        text: 'to go',
        zh: '打包带走',
        traps: { zh: ['在这里吃', '外送到家', '去洗手间'], en: ['for here', 'delivery', 'go out'] },
        examples: [
          { en: 'Can I get this to go?', zh: '这个可以打包带走吗？' },
          { en: 'One large coffee to go, please.', zh: '一杯大杯咖啡，外带。' },
        ],
      },
      {
        text: 'refill',
        zh: '续杯',
        traps: { zh: ['退款', '加冰块', '换一杯别的'], en: ['refund', 'refuel', 'extra ice'] },
        examples: [
          { en: 'Can I get a refill on my coffee?', zh: '我的咖啡可以续杯吗？' },
          { en: 'Refills on soda are free here.', zh: '这里汽水可以免费续杯。' },
        ],
      },
    ],
    questions: [
      {
        en: 'Are you ready to order, or would you like to start with an appetizer?',
        zh: '可以点餐了吗？还是想先来个开胃菜？',
        pattern: 'any',
        answers: ["Let's start with an appetizer. What do you recommend?", "I'm ready to order. I'll have the steak with fries as a side dish."],
      },
      {
        en: 'Do you have any food allergies I should know about?',
        zh: '你有什么食物过敏需要告诉我吗？',
        pattern: 'any',
        answers: ["Yes, I'm allergic to peanuts.", "No, I don't have any food allergies."],
      },
      {
        en: 'What did you eat the last time you went out for dinner?',
        zh: '你上次出去吃晚餐吃了什么？',
        pattern: 'past',
        answers: ['I had pasta and a salad at an Italian restaurant.', 'I went to a Korean barbecue place with my friends, and we ate a lot of meat.'],
      },
      {
        en: 'If the server brought you the wrong dish, what would you do?',
        zh: '如果服务员送错菜，你会怎么做？',
        pattern: 'if',
        answers: ["I would politely tell the server that it's not what I ordered.", 'I would ask the server to bring me the right dish.'],
      },
      {
        en: 'In the US, people usually tip 15 to 20 percent. What do you think about that?',
        zh: '在美国，大家通常给 15% 到 20% 的小费。你觉得怎么样？',
        pattern: 'any',
        answers: ["I think it's a lot, but servers need the tips.", "It's different from my country, but I think it's fair if the service is good."],
      },
    ],
  },
  {
    id: 'u1-4',
    unit: 1,
    n: 4,
    title: 'Getting Around',
    zh: '交通',
    scene: '问路、叫车、坐地铁、买票',
    words: [
      {
        text: 'directions',
        zh: '路线指引',
        traps: { zh: ['方向盘', '目的地', '地图'], en: ['destination', 'map', 'directors'] },
        examples: [
          { en: 'Can you give me directions to the museum?', zh: '可以告诉我去博物馆怎么走吗？' },
          { en: 'I asked a police officer for directions.', zh: '我向警察问路。' },
        ],
      },
      {
        text: 'intersection',
        zh: '十字路口',
        traps: { zh: ['红绿灯', '人行横道', '高速公路出口'], en: ['traffic light', 'interaction', 'introduction'] },
        examples: [
          { en: 'Turn left at the next intersection.', zh: '在下一个十字路口左转。' },
          { en: 'The cafe is right at the intersection of Main and Fifth.', zh: '咖啡店就在 Main 街和第五街的路口。' },
        ],
      },
      {
        text: 'block',
        zh: '街区',
        traps: { zh: ['街角', '小巷', '停车场'], en: ['building', 'corner', 'alley'] },
        examples: [
          { en: "It's just one block from here.", zh: '从这里过去只隔一个街区。' },
          { en: 'Walk two blocks and you will see the station.', zh: '走两个街区就会看到车站。' },
        ],
      },
      {
        text: 'crosswalk',
        zh: '人行横道',
        traps: { zh: ['人行道', '天桥', '十字路口'], en: ['sidewalk', 'overpass', 'crossword'] },
        examples: [
          { en: 'Always cross the street at the crosswalk.', zh: '过马路一定要走人行横道。' },
          { en: 'The car stopped to let us use the crosswalk.', zh: '车子停下来让我们过人行横道。' },
        ],
      },
      {
        text: 'downtown',
        zh: '市中心',
        traps: { zh: ['郊区', '楼下', '小镇'], en: ['suburb', 'downstairs', 'town hall'] },
        examples: [
          { en: 'Is this bus going downtown?', zh: '这班公交车有到市中心吗？' },
          { en: 'Our hotel is in the middle of downtown.', zh: '我们的酒店在市中心正中间。' },
        ],
      },
      {
        text: 'pick up',
        zh: '开车接人',
        traps: { zh: ['挑选', '开车送人', '搭便车'], en: ['drop off', 'pick out', 'hitchhike'] },
        examples: [
          { en: 'The shuttle will pick up guests in front of the hotel at eight.', zh: '接驳车八点会在酒店门口接客人。' },
          { en: 'Can you pick me up at the airport?', zh: '你可以来机场接我吗？' },
        ],
      },
      {
        text: 'subway',
        zh: '地铁',
        traps: { zh: ['公交车', '高铁', '出租车'], en: ['bus', 'railway', 'subtitle'] },
        examples: [
          { en: 'The subway is the fastest way to get around New York.', zh: '在纽约，坐地铁是最快的。' },
          { en: 'We took the subway to the park.', zh: '我们坐地铁去公园。' },
        ],
      },
      {
        text: 'transfer',
        zh: '换乘',
        traps: { zh: ['翻译', '下车', '买票'], en: ['translate', 'get off', 'transport'] },
        examples: [
          { en: 'You need to transfer to the red line at Union Station.', zh: '你要在联合车站换乘红线。' },
          { en: 'Is the transfer free?', zh: '换乘是免费的吗？' },
        ],
      },
      {
        text: 'fare',
        zh: '车费',
        traps: { zh: ['公平的', '告别', '车票'], en: ['fair', 'far', 'ticket'] },
        examples: [
          { en: 'The subway fare is about three dollars.', zh: '地铁车费大约三美元。' },
          { en: 'How much is the taxi fare to the airport?', zh: '坐出租车去机场要多少钱？' },
        ],
      },
    ],
    questions: [
      {
        en: 'Excuse me, you look a little lost. Where are you trying to go?',
        zh: '不好意思，你看起来有点迷路。你要去哪里？',
        pattern: 'any',
        answers: ["I'm trying to get to the museum downtown.", "I'm looking for the subway station. Is it near here?"],
      },
      {
        en: 'How do you usually get around when you travel: subway, bus, or taxi?',
        zh: '你旅行的时候通常怎么移动：地铁、公交车还是出租车？',
        pattern: 'any',
        answers: ["I usually take the subway because it's cheap and fast.", 'I like to walk, but at night I usually take a taxi.'],
      },
      {
        en: 'Have you ever gotten lost in a new city? How did you find your way?',
        zh: '你有没有在陌生的城市迷路过？后来怎么找到路的？',
        pattern: 'past',
        answers: ['Yes, I got lost in Tokyo once. I asked a police officer for directions.', 'Yes, my phone died in Paris, so I asked a shop owner for help.'],
      },
      {
        en: 'If you missed the last subway train at night, how would you get back to your hotel?',
        zh: '如果你错过晚上最后一班地铁，你会怎么回酒店？',
        pattern: 'if',
        answers: ['I would call a taxi or use a ride app.', 'I would ask a friend to pick me up.'],
      },
      {
        en: 'Would you buy a single fare or a day pass? Why?',
        zh: '你会买单程票还是一日票？为什么？',
        pattern: 'any',
        answers: ["I'd buy a day pass because I'm going to take the subway many times.", "A single fare is enough. I'm only taking one trip today."],
      },
    ],
  },
  {
    id: 'u1-boss',
    unit: 1,
    n: 5,
    boss: true,
    title: 'Lost Luggage',
    zh: '行李不见了',
    scene: '在行李转盘等不到行李，跟行李服务处说清楚发生了什么事',
    words: [],
    questions: [
      {
        en: 'Hi, what seems to be the problem?',
        zh: '你好，请问有什么问题？',
        pattern: 'past',
        answers: ["My suitcase didn't come out at baggage claim.", 'I waited at baggage claim for an hour, but my bag never came.'],
      },
      {
        en: 'Which flight did you arrive on, and where did you fly from?',
        zh: '你搭哪一班飞机到的？从哪里飞来？',
        pattern: 'past',
        answers: ['I arrived on flight 208 from Singapore.', 'I flew in from Kuala Lumpur on the morning flight.'],
      },
      {
        en: 'Did you have a layover? Where did you change planes?',
        zh: '你有转机吗？在哪里换飞机？',
        pattern: 'past',
        answers: ['Yes, I had a two-hour layover in Tokyo.', 'Yes, I changed planes in Chicago, and my first flight was delayed.'],
      },
      {
        en: 'What color was your bag, and how big was it?',
        zh: '你的行李是什么颜色、多大？',
        pattern: 'past',
        answers: ['It was a large black suitcase with a red ribbon on it.', 'It was a medium blue bag with wheels.'],
      },
      {
        en: 'When did you last see your bag?',
        zh: '你最后一次看到你的行李是什么时候？',
        pattern: 'past',
        answers: ['I last saw it when I checked it at the airport in Tokyo.', 'I saw it at the check-in counter before my first flight.'],
      },
      {
        en: 'What did you pack in it? Was there anything valuable?',
        zh: '你在里面放了什么？有贵重的东西吗？',
        pattern: 'past',
        answers: ['I packed my clothes and some gifts for my family.', 'There was a new camera in it, but my laptop was in my carry-on.'],
      },
      {
        en: 'Had you put a name tag on your bag before you checked it?',
        zh: '你托运之前有没有在行李上挂名牌？',
        pattern: 'past',
        answers: ['Yes, I had put a name tag with my phone number on it.', "No, I hadn't put a name tag on it. I forgot."],
      },
      {
        en: 'If you had known this would happen, what would you have done differently?',
        zh: '如果你早知道会这样，你会怎么做得不一样？',
        pattern: 'if',
        answers: ['If I had known, I would have packed my important things in my carry-on.', 'I would have taken a photo of my bag before I checked it.'],
      },
    ],
  },
]
