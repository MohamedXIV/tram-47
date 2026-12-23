// Tram 47 — Layer A Authored Ink Scene (Arabic 1940s Egyptian Dialect)
// Scene: First encounter with Nadia (morning Tram 47 commuter).

صباح الخير! يظهر إننا مستنيين نفس الترام... رايح وسط البلد أنت كمان؟ أنا نادية. # speaker:nadia # expression:curious

* [أهلاً يا آنسة نادية! فعلاً باخد ترام ٤٧ من هنا، وباين إن المشوار هيجمعنا كتير.]
    يا أهلاً وسهلاً! بس نصيحة من مجربة: الترام ده لو اتأخرت عنه دقيقة، الكمساري يبصلك بنظرة لوم تكفي الأسبوع كله. # expression:smile_warm # effect:add_flag:met_nadia # effect:rel:nadia:player:familiarity:12:affection:8 # effect:belief:nadia:player_commutes_tram47:true:told
    -> closing

* [تشرفت يا آنسة نادية! شايف معاكي كتاب... بتقري إيه في السكة؟]
    دي مجموعة قصص قصيرة جديدة، أصل مشوار وسط البلد بالترام بيحلو بالقراءة. لو بتحب الكتب، ممكن أرشحلك مكتبة هايلة جنب الميدان! # expression:encouraging # effect:add_flag:met_nadia # effect:rel:nadia:player:familiarity:14:affection:10:respect:6 # effect:belief:nadia:player_likes_books:true:told
    -> closing

=== closing ===
فرصة سعيدة جداً <<address>>... أكيد هنتقابل تاني عند المحطة. نهارك لطيف! # expression:smile_warm
-> END
