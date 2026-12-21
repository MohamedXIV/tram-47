// Tram 47 — Layer A Authored Ink Scene (English)
// Scene: First encounter with Nadia (morning Tram 47 commuter & neighbor).

Good morning! It seems we are waiting for the very same tram... You are the new tenant on the second floor, aren't you? I am Nadia. # speaker:nadia # expression:curious

* [Pleased to meet you, Miss Nadia! I just moved in—looks like Tram 47 will make us daily neighbors.]
    Welcome to the building! A word of advice from a veteran commuter: miss Tram 47 by a single minute and the conductor gives you a look that lasts all week. # expression:smile_warm # effect:add_flag:met_nadia # effect:rel:nadia:player:familiarity:12:affection:8 # effect:belief:nadia:player_lives_second_floor:true:told
    -> closing

* [A pleasure, Miss Nadia! I notice you are carrying a book—what are you reading on the commute?]
    A new collection of short stories—the ride downtown is much lovelier with a good chapter. If you enjoy reading, I know a wonderful bookshop near the square! # expression:encouraging # effect:add_flag:met_nadia # effect:rel:nadia:player:familiarity:14:affection:10:respect:6 # effect:belief:nadia:player_likes_books:true:told
    -> closing

=== closing ===
So lovely meeting you, Effendi... I am sure we will cross paths again on the staircase or by the tram stop. Have a bright day! # expression:smile_warm
-> END
