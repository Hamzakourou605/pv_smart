from .text import norm

FEMALE = set("""abir afaf aicha aida amina amira asma asmaa aya basma bouchra chaimae chaima chaymae doha douaa douae
dounia fadwa farah fatima firdaousse ghalia ghita hadil hadile hafssa hajar hanaa hanane hiba ibtissam ihssane
ikram ikrame imane inass ines insaf jihane kaoutar kawtar kenza khadija khaoula laila leila latifa lina maha
majdouline manal maroua maryam mariam meriam meriem meryem menatallah mountaha mounat narjiss nihal nisrine noha
nouhaila nour oumaima oumeima oumnia raghad rania rim rita salma samia samiha sara siham sofia wijdane wissal
yasmine yassmine yousra zineb josee magali marie soumia sanaa rajae ghizlane houda hind ikhlas ilham lamia lamiae
loubna lobna malak nawal nezha rachida safae sabrine salwa sana sihame sihem soukaina widad zahra zakia hasnae
ghofrane aziza btissam btissame dalal fatiha fatine hasna houria imen jamila karima mouna nabila nadia naima rabab
rahma saida sakina soraya wafae wiam zhor nada leonsca""".split())
MALE = set("""abdellah abderrahim abdoullah achraf adam ahmed ahmet akram alexander anas anass anwar atae ayman christophe
eghlahoum esaie fadi hafid hamza hassan ilias ilyas imad ismail issam khalil mahamat marwan mehdi mohamed mohammed
mustapha nasr othmane ouail oussama reda redwane riad rida saad said seddik souhaib soulaymane tachfine taha wadi
walid wassim xavier yahia yahya yasser yassine yassir younes youssef zaid zakariae zakaria""".split())


def from_value(v):
    n = norm(v)
    if n in {"f", "feminin", "fille", "femme", "female"}:
        return "F"
    if n in {"m", "masculin", "garcon", "homme", "male"}:
        return "M"
    return None


def guess(prenom):
    for t in norm(prenom).split()[:2]:
        if t in ("el", "abd", "abdel"):
            continue
        if t in FEMALE:
            return "F"
        if t in MALE:
            return "M"
    return None
