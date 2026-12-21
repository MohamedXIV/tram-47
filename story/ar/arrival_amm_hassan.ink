// Tram 47 — Layer A Authored Ink Scene (Arabic 1940s Egyptian Dialect)
// Scene: First greeting with Amm Hassan (the doorman) outside the building.

# speaker:amm_hassan
# expression:smile_warm
أهلاً وسهلاً يا أفندي! نورت العمارة والحي كله. أنا عم حسن البواب، وتحت أمرك في أي وقت.

* [شكراً يا عم حسن، الحي هنا هادي وجميل فعلاً.]
    # expression:knowing
    آه يا سيدي، شارعنا في ١٩٤٧ لسه محافظ على روحه! بس خد بالك: ترام ٤٧ بيعدي من المحطة اللي على الشمال في ميعاده بالدقيقة، وكشك الجرائد على اليمين بينزّل الجورنال بدري.
    # effect:add_flag:met_amm_hassan_intro
    # effect:rel:amm_hassan:player:familiarity:12:trust:6
    # effect:belief:amm_hassan:player_warm_first_impression:true:told
    -> closing

* [أول يوم لي هنا وبدور على شغل محترم بسرعة.]
    # expression:encouraging
    ربنا يفتحها في وشك يا أفندي! اقعد بس اقرأ باب «وظائف خالية» في الجورنال — سواء من الكشك هنا أو اللي سايبينه لك على ترابيزة الراديو فوق — وإن شاء الله من بكرة تركب الترام على مكتبك.
    # effect:add_flag:met_amm_hassan_intro
    # effect:rel:amm_hassan:player:familiarity:10:respect:8
    # effect:belief:amm_hassan:player_job_hunting:true:told
    -> closing

=== closing ===
# expression:smile_warm
شقتك في الدور التاني مفتاحها جاهز، ولو احتجت أي قطعة أثاث شيك، معرض الزمالك أهو على أول الشارع. نهارك سعيد يا أفندي!
-> END
