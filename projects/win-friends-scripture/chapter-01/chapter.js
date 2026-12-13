/* Win Friends & Scripture — one chapter.
 *
 * To add the next chapter:
 * 1. Copy this folder to chapter-02/ (index.html can stay as it is).
 * 2. Replace the CHAPTER object below.
 * 3. In ../outline.json set that row's status to "live" and href to "chapter-02/".
 *
 * Verse text is the English Standard Version (ESV). Keep the translation label and the copyright notice.
 * Do not paste Carnegie's prose. A short phrase, or the principle line, is enough of his wording.
 * Summary, notes, and questions stay in our own words.
 *
 * retelling.segments walks the chapter in reading order. Each segment has:
 * heading, lookFor (a few words, not a quotation), paragraphs, verses.
 * The paragraphs summarize what the chapter says. No moral of our own. Do not track his sentences.
 */
window.CHAPTER = {
  week: 1,
  weeks: 30,
  partName: "Part One · Fundamental Techniques in Handling People",
  chapter: 1,
  title: "If You Want to Gather Honey, Don't Kick Over the Beehive",
  principle: "Don't criticize, condemn, or complain.",
  lede: "All truth finds its source in the Bible. Carnegie borrowed this principle. We are taking it back to the verses, one chapter a week.",
  sourceNote: "The chapter title and the principle line are Carnegie's. The summary is ours. Verse text is the English Standard Version (ESV).",
  summary: [
    "If you want honey, do not kick the beehive: criticism, condemnation, and complaint sting pride, and the person you aimed at defends himself instead of changing."
  ],
  retelling: {
    note: "What the chapter says, in reading order. Read the book itself together too.",
    segments: [
      {
        heading: "Two Gun Crowley",
        lookFor: "the 1931 New York siege",
        paragraphs: [
          "On May 7, 1931, police cornered a gunman the papers called Two Gun Crowley in a top-floor apartment on Manhattan’s West Side. During the siege he wrote a note calling himself a weary, kind man who would do nobody any harm. He had shot a policeman who asked to see a license. At Sing Sing he still said he had fired in self-defense."
        ],
        verses: [
          {
            ref: "Proverbs 21:2",
            text: "Every way of a man is right in his own eyes, but the LORD weighs the heart.",
            note: "Crowley’s note and his last account both cleared him. The proverb says that is common, and that God is not bound by the account."
          }
        ]
      },
      {
        heading: "Capone and Schultz",
        lookFor: "the Chicago boss, then the New York racketeer",
        paragraphs: [
          "Al Capone described himself as a man who had given people a good time and been repaid with abuse and a life on the run. Dutch Schultz, before he was shot in Newark in 1935, told the press he was a public benefactor."
        ],
        verses: [
          {
            ref: "Luke 18:11",
            text: "The Pharisee, standing by himself, prayed thus: 'God, I thank you that I am not like other men, extortioners, unjust, adulterers, or even like this tax collector.",
            note: "The prayer thanks God for a flattering comparison. Capone and Schultz ran the same comparison, with the public in the role of the ungrateful."
          }
        ]
      },
      {
        heading: "Sing Sing",
        lookFor: "the longtime warden of Sing Sing",
        paragraphs: [
          "Lewis Lawes, longtime warden of Sing Sing, said very few of the men there thought of themselves as bad. They explained why the safe had to be opened or the gun had to come out, and some argued they should not have been locked up at all. Carnegie applies that to everyone else: people almost never blame themselves."
        ],
        verses: [
          {
            ref: "Romans 2:1",
            text: "Therefore you have no excuse, O man, every one of you who judges. For in passing judgment on another you condemn yourself, because you, the judge, practice the very same things.",
            note: "Paul will not let the reader stand outside the prison story. The habit you can see in them is the habit you use."
          }
        ]
      },
      {
        heading: "Wanamaker",
        lookFor: "the man who built the department stores",
        paragraphs: [
          "John Wanamaker said he learned thirty years earlier that it is foolish to scold. Carnegie says he himself was much slower to see it. Criticism puts a person on the defensive and makes him justify himself. It wounds his pride, hurts his sense of importance, and arouses resentment."
        ],
        verses: [
          {
            ref: "Proverbs 12:18",
            text: "There is one whose rash words are like sword thrusts, but the tongue of the wise brings healing.",
            note: "The reckless word cuts. After that cut, what you hear back is not reflection. It is pain, then a case for the defense."
          },
          {
            ref: "James 4:11–12",
            text: "11 Do not speak evil against one another, brothers. The one who speaks against a brother or judges his brother, speaks evil against the law and judges the law. But if you judge the law, you are not a doer of the law but a judge.\n12 There is only one lawgiver and judge, he who is able to save and to destroy. But who are you to judge your neighbor?",
            note: "A scolding that puts a brother on trial takes a chair that belongs to God. James asks who we think we are."
          }
        ]
      },
      {
        heading: "Skinner",
        lookFor: "the experiments that set reward against punishment",
        paragraphs: [
          "B. F. Skinner found that an animal rewarded for good behavior learned faster and kept the lesson longer than an animal punished for bad behavior. Later studies, the chapter says, found the same pattern in people. Criticizing does not make a lasting change, and it often brings resentment."
        ],
        verses: [
          {
            ref: "Romans 2:4",
            text: "Or do you presume on the riches of his kindness and forbearance and patience, not knowing that God's kindness is meant to lead you to repentance?",
            note: "Scripture’s account of how people actually change puts goodness ahead of the blow. God’s own method is patience, and it is the method that leads to repentance."
          }
        ]
      },
      {
        heading: "The hard hats",
        lookFor: "the safety man and the hats that came off",
        paragraphs: [
          "George B. Johnston, a safety man, had to get an engineering crew to wear hard hats. When he ordered it, they complied until he was out of sight, then took the hats off. He asked whether the hats were uncomfortable and reminded them, without heat, what the hats were for. The hats stayed on."
        ],
        verses: [
          {
            ref: "Proverbs 15:1",
            text: "A soft answer turns away wrath, but a harsh word stirs up anger.",
            note: "Johnston’s second try was softer, and it did the work the order could not. The sharp version had only stirred the resistance."
          }
        ]
      },
      {
        heading: "Roosevelt and Taft",
        lookFor: "the election that broke a friendship and a party",
        paragraphs: [
          "Theodore Roosevelt chose William Howard Taft to follow him as president, then decided Taft had gone soft, said so in public, and ran against him in 1912. The Republican vote split, and Woodrow Wilson won. Taft, in tears, said he did not see how he could have done otherwise."
        ],
        verses: [
          {
            ref: "1 Peter 3:9",
            text: "Do not repay evil for evil or reviling for reviling, but on the contrary, bless, for to this you were called, that you may obtain a blessing.",
            note: "Roosevelt answered disappointment with a public attack, and Taft did not come around. Peter’s instruction is the opposite move: do not trade railing for railing."
          },
          {
            ref: "Proverbs 18:19",
            text: "A brother offended is more unyielding than a strong city, and quarreling is like the bars of a castle.",
            note: "Once the offense is public, the person is harder to reach, not easier. The 1912 split is that verse at the scale of a party."
          }
        ]
      },
      {
        heading: "Teapot Dome",
        lookFor: "the oil scandal and the cabinet officer",
        paragraphs: [
          "Albert B. Fall, secretary of the interior under Warren Harding, secretly leased naval oil reserves at Teapot Dome and Elk Hills. He went to prison, the first cabinet officer to serve time for a crime in office. He went on insisting that he was not a man who would do wrong."
        ],
        verses: [
          {
            ref: "Proverbs 16:2",
            text: "All the ways of a man are pure in his own eyes, but the LORD weighs the spirit.",
            note: "Fall’s refusal to repent is the proverb in a courtroom. A man can be convicted and still call his own way clean. God weighs what the verdict does not."
          }
        ]
      },
      {
        heading: "Lincoln and Shields",
        lookFor: "the anonymous letters and the duel that was stopped",
        paragraphs: [
          "In the autumn of 1842, Lincoln wrote anonymous letters mocking James Shields, an Illinois official. Shields traced the letters and challenged him. They met on a sandbar in the Mississippi with cavalry broadswords, and their seconds stopped the duel."
        ],
        verses: [
          {
            ref: "James 3:8–10",
            text: "8 but no human being can tame the tongue. It is a restless evil, full of deadly poison.\n9 With it we bless our Lord and Father, and with it we curse people who are made in the likeness of God.\n10 From the same mouth come blessing and cursing. My brothers, these things ought not to be so.",
            note: "A mocking letter is a small thing until someone is standing opposite you with a sword. James treats that kind of speech as poison, not as wit."
          }
        ]
      },
      {
        heading: "After the duel",
        lookFor: "the years after the duel, and the line he kept",
        paragraphs: [
          "Lincoln never wrote an insulting letter again, and he almost never criticized anybody. He kept the line from Jesus: \"Judge not, that you be not judged.\""
        ],
        verses: [
          {
            ref: "Matthew 7:1–2",
            text: "1 \"Judge not, that you be not judged.\n2 For with the judgment you pronounce you will be judged, and with the measure you use it will be measured to you.",
            note: "This is the line associated with Lincoln in the chapter. He treated it as a rule for his own mouth, not as a decoration."
          }
        ]
      },
      {
        heading: "The letter he did not send",
        lookFor: "the general after Gettysburg",
        paragraphs: [
          "After Gettysburg, Lee’s army was pinned against a flooded Potomac. Lincoln wanted General Meade to attack before the chance closed. Meade waited, and Lee got away. Lincoln wrote a severe letter and did not send it. The draft was still among his papers when he died."
        ],
        verses: [
          {
            ref: "James 1:19–20",
            text: "19 Know this, my beloved brothers: let every person be quick to hear, slow to speak, slow to anger;\n20 for the anger of man does not produce the righteousness of God.",
            note: "The unsent letter is the verse practiced. He was slow to speak, because his wrath was not going to produce the victory he wanted."
          },
          {
            ref: "Proverbs 19:11",
            text: "Good sense makes one slow to anger, and it is his glory to overlook an offense.",
            note: "Holding the letter was not timidity. The proverb calls that delay discretion, and calls the decision to let the offense pass a glory."
          }
        ]
      },
      {
        heading: "A letter of Carnegie's",
        lookFor: "the letter to a well-known writer, and the line at the bottom",
        paragraphs: [
          "As a young man Carnegie wrote a famous author and added a note that someone else had taken the letter down and that he had not read it over. The author answered the carelessness, not the letter. Years later, when that author died, Carnegie noticed he was still sore about the reply."
        ],
        verses: [
          {
            ref: "Ephesians 4:31–32",
            text: "31 Let all bitterness and wrath and anger and clamor and slander be put away from you, along with all malice.\n32 Be kind to one another, tenderhearted, forgiving one another, as God in Christ forgave you.",
            note: "The story is what bitterness looks like when it is nursed. Paul says to put it down, and he grounds the ability to do that in having been forgiven."
          }
        ]
      },
      {
        heading: "The principle",
        lookFor: "the turn from the stories to the principle",
        paragraphs: [
          "The principle is: don't criticize, condemn, or complain. Carnegie says criticizing is easy, and that understanding and forgiving take character and self-control."
        ],
        verses: [
          {
            ref: "Matthew 7:3–5",
            text: "3 Why do you see the speck that is in your brother's eye, but do not notice the log that is in your own eye?\n4 Or how can you say to your brother, 'Let me take the speck out of your eye,' when there is the log in your own eye?\n5 You hypocrite, first take the log out of your own eye, and then you will see clearly to take the speck out of your brother's eye.",
            note: "Jesus does not say the speck is imaginary. He says you cannot see it until you have dealt with your own log. That is the discipline the stories have been circling."
          },
          {
            ref: "John 8:7",
            text: "And as they continued to ask him, he stood up and said to them, \"Let him who is without sin among you be the first to throw a stone at her.\"",
            note: "The accusers had a case. They still did not qualify to carry it out. Condemnation requires a cleanliness none of the stories can find."
          }
        ]
      },
      {
        heading: "Bob Hoover",
        lookFor: "the air show, the dead engines, and the mechanic",
        paragraphs: [
          "Test pilot Bob Hoover was flying at an air show when both engines quit. A mechanic had filled them with jet fuel. Hoover landed the plane. The mechanic was shaken. Hoover did not lecture him. He told him to service the plane the next day, because a bawling-out might teach him to hide the next mistake."
        ],
        verses: [
          {
            ref: "Galatians 6:1",
            text: "Brothers, if anyone is caught in any transgression, you who are spiritual should restore him in a spirit of gentleness. Keep watch on yourself, lest you too be tempted.",
            note: "Hoover restored the man instead of exhibiting him. The verse adds the warning that belongs with that mercy: you can make the same kind of mistake."
          },
          {
            ref: "Ephesians 4:29",
            text: "Let no corrupting talk come out of your mouths, but only such as is good for building up, as fits the occasion, that it may give grace to those who hear.",
            note: "What Hoover said next had to be usable by the person who heard it. A tirade would have failed that test. The assignment for the next day did not."
          },
          {
            ref: "Matthew 18:15",
            text: "\"If your brother sins against you, go and tell him his fault, between you and him alone. If he listens to you, you have gained your brother.",
            note: "When a fault does have to be named, Jesus says to name it to the person, alone, in hope of gaining him. Hoover would not even make a public case of it."
          }
        ]
      },
      {
        heading: "Breakfast",
        lookFor: "the father keeping score of small faults",
        paragraphs: [
          "The chapter ends with a father at breakfast, going on about how his son eats, the state of the boy’s shoes, and the holes in his socks. Later the boy comes to the study door and kisses him. The father, telling it afterward, is ashamed that he had been finding fault and had missed the affection."
        ],
        verses: [
          {
            ref: "Ephesians 6:4",
            text: "Fathers, do not provoke your children to anger, but bring them up in the discipline and instruction of the Lord.",
            note: "The editorial is a picture of provocation: a running critique that trains a child to brace, not to grow. Paul names the father’s task differently."
          },
          {
            ref: "Philippians 2:14",
            text: "Do all things without grumbling or disputing,",
            note: "The breakfast inventory is complaint, sustained. The verse cuts off the muttering as well as the formal rebuke. The principle includes both."
          }
        ]
      }
    ]
  },
  fence: {
    title: "Before you answer",
    paragraphs: [
      "\"Don't criticize\" is easy to hear as \"never say that anything is wrong.\" It is not that. Matthew 7:5 still sends you to the speck, after the log is out. Galatians 6:1 says restore the person, gently, watching yourself. Matthew 18:15 says go alone. What this chapter and these verses rule out is condemning someone, complaining about him, and cutting him down where other people can hear.",
    ]
  },
  questions: [
    "Where, at school or at work or on a team, did you tell the story so that you came out clean?",
    "Whose fault have you been naming out there, and what in you makes that fault so easy to see?",
    "Who did you put on trial in a conversation, a text, or a group they were not part of?",
    "What angry message is already drafted — a text, an email, a remark — and what happens if you never send it?",
    "Where does a real fault still need a private word, and what would saying it in front of other people cost?",
    "Where are you keeping score of small faults and missing the person in front of you?"
  ],
  challenge: {
    title: "Seven days, hold the sentence",
    intro: "Home is the place, unless your sharp words actually come out with a team or at work — then practice it there.",
    steps: [
      "Do not complain about a person, and do not criticize someone out loud.",
      "When a sharp sentence shows up, hold it. Notice the part of the story you usually leave out.",
      "Once, give a soft answer on purpose, in a moment when a harsh one would have been easier.",
      "If a real wrong has to be named, name it to the person, alone, in one or two sentences, then stop. No recap to anyone else."
    ],
    close: "On the last day, say Proverbs 15:1. Notice one place the week was harder than you expected, and one sentence you are glad you did not send."
  },
  memory: {
    ref: "Proverbs 15:1",
    translation: "ESV",
    text: "A soft answer turns away wrath, but a harsh word stirs up anger.",
    note: "Say it together on the first evening and again on the last. If you want a second line, Matthew 7:1 is the one Lincoln kept: \"Judge not, that you be not judged.\""
  },
  copyright: "Scripture quotations are from the ESV\u00ae Bible (The Holy Bible, English Standard Version\u00ae), \u00a9 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be quoted in any publication or product made available to the public that is sold or offered for sale."
};
