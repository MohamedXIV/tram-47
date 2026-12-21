Welcome to Cairo, son—fresh off the train with your wooden suitcase! Have a glass of mint tea on the house; this alley is warmer than it looks. # speaker:moallem_abdo # expression:smile_warm # effect:add_flag:met_moallem_abdo
* [I came from the countryside to make my own way in Cairo.] -> countryside_dream
* [Thank you, Moallem Abdo—where can I find decent work?] -> ask_work

=== countryside_dream ===
Half the great Effendis of Cairo started in a rooftop room right here before moving up to Zamalek. Keep your heart steady! # speaker:moallem_abdo # expression:encouraging # effect:record_belief:moallem_abdo:player_origin:countryside:told # effect:adjust_relationship:moallem_abdo:player:familiarity=8,affection=6
-> END

=== ask_work ===
Check the morning paper on the board beside my ahwa, then walk to the end of the alley to reach Tram 47 Avenue. Good fortune to you! # speaker:moallem_abdo # expression:knowing # effect:record_belief:moallem_abdo:player_ambitious:true:told # effect:adjust_relationship:moallem_abdo:player:familiarity=6,respect=6
-> END
