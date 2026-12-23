// Tram 47 — Layer A Authored Ink Scene (English)
// Scene: First greeting with Amm Hassan (the doorman) outside the Effendiya building.

Welcome, <<address>>! You brighten our street and the whole block. I am Amm Hassan, the building doorman—at your service if you ever need directions around the neighborhood. # speaker:amm_hassan # expression:smile_warm

* [Thank you, Amm Hassan. This Tram 47 street feels wonderfully peaceful.]
    Ah, our street in 1947 still keeps its old grace! Just remember: Tram 47 passes the stop on the left right on the dot, and the newsstand on the right sets out the morning paper early. # expression:knowing # effect:add_flag:met_amm_hassan_intro # effect:rel:amm_hassan:player:familiarity:12:trust:6 # effect:belief:amm_hassan:player_warm_first_impression:true:told
    -> closing

* [I am looking for a respectable office post downtown.]
    May fortune open its doors to you, <<address>>! Check the Classifieds in the morning paper at the newsstand on the right, and soon enough you will be boarding Tram 47 for work. # expression:encouraging # effect:add_flag:met_amm_hassan_intro # effect:rel:amm_hassan:player:familiarity:10:respect:8 # effect:belief:amm_hassan:player_job_hunting:true:told
    -> closing

=== closing ===
And if you ever decide to lease a flat in our building, keep an eye on the real-estate listings in the paper—Zamalek Furnishings is right down the sidewalk too. Good day, <<address>>! # expression:smile_warm
-> END
