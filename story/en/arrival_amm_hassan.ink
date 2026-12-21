// Tram 47 — Layer A Authored Ink Scene (English)
// Scene: First greeting with Amm Hassan (the doorman) outside the building.

# speaker:amm_hassan
# expression:smile_warm
Welcome, Effendi! You brighten the building and the whole street. I am Amm Hassan, the doorman—at your service anytime.

* [Thank you, Amm Hassan. This neighborhood feels wonderfully peaceful.]
    # expression:knowing
    Ah, our street in 1947 still keeps its old grace! Just remember: Tram 47 passes the stop on the left right on the dot, and the newsstand on the right sets out the morning paper early.
    # effect:add_flag:met_amm_hassan_intro
    # effect:rel:amm_hassan:player:familiarity:12:trust:6
    # effect:belief:amm_hassan:player_warm_first_impression:true:told
    -> closing

* [It is my first day here, and I am eager to find a respectable office post.]
    # expression:encouraging
    May fortune open its doors to you, Effendi! Check the Classifieds in the morning paper—either at the street newsstand or on your radio table upstairs—and by tomorrow you will be boarding Tram 47 for work.
    # effect:add_flag:met_amm_hassan_intro
    # effect:rel:amm_hassan:player:familiarity:10:respect:8
    # effect:belief:amm_hassan:player_job_hunting:true:told
    -> closing

=== closing ===
# expression:smile_warm
Your second-floor flat is ready whenever you wish to go up, and if you want classic pieces for the room, Zamalek Furnishings is right down the sidewalk. Good day, Effendi!
-> END
