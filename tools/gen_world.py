# Regenerates the 13 job-offer countries in data/nations.json from tools/world_towns.py.
# Usage: python3 -I tools/gen_world.py data/nations.json tools
# It adds or replaces those countries and leaves Norway, Colombia and Korea alone (it re-indents the file).
# Club words are local features checked against real club nicknames; the FIX table renames collisions.
import json, sys, re, unicodedata, hashlib, importlib.util
sys.path.insert(0, sys.argv[2])
spec = importlib.util.spec_from_file_location('world_towns', sys.argv[2] + '/world_towns.py'); wt = importlib.util.module_from_spec(spec); spec.loader.exec_module(wt)
path = sys.argv[1]; D = json.load(open(path, encoding='utf-8'))
# rename anything that collides with a real club's name or nickname, and de-duplicate towns
FIX = {('argentina','Lanús'):'Quinta', ('argentina','Quilmes'):'Ribera', ('argentina','Morón'):'Plaza', ('argentina','Lomas de Zamora'):'Parque',
  ('mexico','Culiacán'):'Valle', ('mexico','Durango'):'Fílmicos', ('mexico','Veracruz'):'Danzón', ('mexico','León'):'Curtidores', ('mexico','Tampico'):'Esteros', ('mexico','Saltillo'):'Nogales',
  ('usa','Green Bay'):'Fox River', ('usa','Milwaukee'):'Riverwalk', ('usa','Seattle'):'Emerald', ('australia','Parramatta'):'Wharf', ('nigeria','Aba'):'Ariaria',
  ('italy','Roma'):'Tevere', ('italy','Venezia'):'Gondola', ('italy','Ferrara'):'Biciclette', ('italy','Brescia'):'Mille Miglia', ('italy','Benevento'):'Torrone', ('italy','Carrara'):'Cave'}
TOWNFIX = {('argentina','Mendoza Ciudad'):('Godoy Cruz','Mendoza'), ('nigeria','Osogbo Central'):('Iwo','Osun'), ('australia','Liverpool NSW'):('Liverpool','New South Wales'), ('usa','Birmingham AL'):('Birmingham','Alabama')}
META = {
 'england': dict(name='England', flag='🏴', color='#C8102E', cname='St George', order='given-family', de=False, lang='en',
   blurb='Market towns, mill towns and the big cities: a pyramid older than anywhere else.', tiers=[('Sunday League','Park pitches'),('Non-League','The terraces'),('The Football League','Floodlights'),('The Top Flight','The summit')],
   cal='europe', first='Jack Harry Oliver George Charlie Jacob Alfie Noah Oscar Leo Archie Joshua Thomas James Ethan Mason Lewis Callum Ryan Kieran', last='Smith Jones Taylor Brown Williams Wilson Johnson Davies Robinson Wright Thompson Evans Walker White Roberts Green Hall Wood Jackson Clarke'),
 'spain': dict(name='Spain', flag='🇪🇸', color='#F1BF00', cname='Oro', order='given-family', de=True, lang='es',
   blurb='Hanging houses, sherry cellars and two of the biggest cities in football.', tiers=[('Regional','El barro'),('Tercera','La grada'),('Segunda','Los focos'),('Primera','La cima')],
   cal='europe', first='Pablo Hugo Álvaro Mario Diego Javier Sergio Adrián Iker Marcos Raúl Rubén Iván Jorge Dani Carlos Unai Aitor Gonzalo Víctor', last='García Fernández González Rodríguez López Martínez Sánchez Pérez Gómez Martín Jiménez Ruiz Hernández Díaz Moreno Muñoz Álvarez Romero Navarro Torres'),
 'germany': dict(name='Germany', flag='🇩🇪', color='#FFCE00', cname='Gold', order='given-family', de=False, lang='de',
   blurb='Half-timbered towns, coal-pit cities and terraces that stand all game.', tiers=[('Kreisliga','The village pitch'),('Oberliga','The terrace'),('Zweite Liga','The floodlights'),('Bundesliga','The summit')],
   cal='europe', first='Lukas Leon Finn Jonas Paul Felix Elias Noah Luis Ben Maximilian Niklas Tim Jan Moritz Julian Philipp Tobias Florian Kai', last='Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Richter Klein Wolf Schröder Neumann Schwarz Zimmermann Braun Krüger'),
 'italy': dict(name='Italy', flag='🇮🇹', color='#009246', cname='Verde', order='given-family', de=False, lang='it',
   blurb='Hill towns, marble quarries and volcano cities. Defending is an art here.', tiers=[('Eccellenza','Il campetto'),('Serie D','La curva'),('Serie B','I riflettori'),('Serie A','La vetta')],
   cal='europe', first='Lorenzo Leonardo Francesco Alessandro Mattia Andrea Gabriele Riccardo Tommaso Edoardo Matteo Giuseppe Federico Davide Marco Luca Simone Nicola Stefano Paolo', last='Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco Bruno Gallo Conti De Luca Mancini Costa Giordano Rizzo Lombardi Moretti'),
 'france': dict(name='France', flag='🇫🇷', color='#0055A4', cname='Bleu', order='given-family', de=False, lang='fr',
   blurb='Walled cities, champagne towns and the Mediterranean ports.', tiers=[('Régional','Le terrain'),('National','La tribune'),('Ligue 2','Les projecteurs'),('Ligue 1','Le sommet')],
   cal='europe', first='Lucas Hugo Louis Gabriel Arthur Jules Adam Raphaël Léo Nathan Théo Mathis Enzo Maxime Antoine Baptiste Clément Yanis Romain Kylian', last='Martin Bernard Dubois Thomas Robert Richard Petit Durand Leroy Moreau Simon Laurent Lefebvre Michel Garcia David Bertrand Roux Vincent Fournier'),
 'netherlands': dict(name='Netherlands', flag='🇳🇱', color='#FF7F00', cname='Oranje', order='given-family', de=False, lang='nl',
   blurb='Windmill villages, cheese towns and port cities below sea level.', tiers=[('Amateurs','De polder'),('Tweede Divisie','De tribune'),('Eerste Divisie','De lichtmasten'),('Eredivisie','De top')],
   cal='europe', first='Daan Sem Lucas Levi Finn Milan Jesse Bram Thijs Luuk Ruben Tim Lars Stijn Joris Niels Sven Bas Koen Wout', last='de Jong Jansen de Vries van den Berg van Dijk Bakker Janssen Visser Smit Meijer de Boer Mulder de Groot Bos Vos Peters Hendriks van Leeuwen Dekker Brouwer'),
 'brazil': dict(name='Brazil', flag='🇧🇷', color='#009C3B', cname='Verde', order='given-family', de=False, lang='pt',
   blurb='Gold-rush towns, river ports and megacities where everyone plays.', tiers=[('Várzea','O campinho'),('Série D','A arquibancada'),('Série B','Os refletores'),('Série A','O topo')],
   cal='brazil', first='Gabriel Lucas Matheus Pedro Guilherme Rafael Felipe Bruno Thiago Vinícius Gustavo Leonardo Rodrigo Diego Caio Igor André Danilo Everton Wellington', last='Silva Santos Oliveira Souza Rodrigues Ferreira Alves Pereira Lima Gomes Costa Ribeiro Martins Carvalho Almeida Lopes Soares Fernandes Vieira Barbosa'),
 'argentina': dict(name='Argentina', flag='🇦🇷', color='#74ACDF', cname='Celeste', order='given-family', de=True, lang='es',
   blurb='From the end of the world to the tango halls: a country that lives for the game.', tiers=[('Liga Regional','El potrero'),('Federal A','La tribuna'),('Primera Nacional','Las luces'),('Primera División','La cumbre')],
   cal='argentina', first='Santiago Mateo Benjamín Thiago Joaquín Tomás Lautaro Valentín Facundo Nicolás Franco Ezequiel Gonzalo Agustín Matías Leandro Julián Emiliano Rodrigo Marcos', last='González Rodríguez Gómez Fernández López Díaz Martínez Pérez García Sánchez Romero Sosa Álvarez Torres Ruiz Ramírez Flores Benítez Acosta Medina'),
 'usa': dict(name='USA', flag='🇺🇸', color='#3C3B6E', cname='Navy', order='given-family', de=False, lang='en',
   blurb='Canyon towns, river cities and coast-to-coast markets. Touchline gives it a pyramid.', tiers=[('Amateur','The rec field'),('Semi-Pro','The bleachers'),('Second Division','The lights'),('First Division','The summit')],
   cal='usa', first='Tyler Brandon Jordan Austin Cody Dylan Logan Hunter Mason Caleb Wyatt Garrett Cole Trevor Jake Chase Connor Ryan Marcus Andre', last='Miller Davis Anderson Thomas Jackson Harris Martin Thompson Moore Clark Lewis Lee Walker Allen Young King Scott Baker Adams Nelson'),
 'mexico': dict(name='Mexico', flag='🇲🇽', color='#006847', cname='Verde', order='given-family', de=True, lang='es',
   blurb='Silver towns, cenotes and a capital at altitude. Two tournaments a year.', tiers=[('Liga Amateur','La cancha'),('Liga Premier','La tribuna'),('Liga de Expansión','Las luces'),('Liga MX','La cima')],
   cal='mexico', first='José Luis Juan Miguel Alejandro Jesús Fernando Ricardo Eduardo Raúl Hugo Héctor Edson Uriel Diego Érick Rogelio Hirving Orbelín Santiago', last='Hernández García Martínez López González Pérez Rodríguez Sánchez Ramírez Cruz Flores Gómez Morales Vázquez Reyes Jiménez Torres Díaz Gutiérrez Ruiz'),
 'japan': dict(name='Japan', flag='🇯🇵', color='#BC002D', cname='Hinomaru', order='family-given', de=False, lang='ja',
   blurb='Castle towns, hot-spring villages and neon cities. Autumn to spring since 2026.', tiers=[('Chiiki','Tsuchi · the earth'),('JFL','Kanko · the stand'),('J2','Shomei · the lights'),('J1','Choten · the summit')],
   cal='japan', first='Haruto Sota Yuto Riku Ren Kaito Hayato Daiki Takumi Kenta Shota Ryo Yuki Kazuki Shun Takuma Ritsu Daichi Kaoru Genki', last='Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Sasaki Yamaguchi Matsumoto Inoue Kimura Hayashi Shimizu Mori'),
 'nigeria': dict(name='Nigeria', flag='🇳🇬', color='#008751', cname='Green', order='given-family', de=False, lang='en',
   blurb='Sacred groves, dye pits and Lagos. Football everywhere, all year.', tiers=[('Amateur League','The sand pitch'),('Nationwide League','The stands'),('NNL','The floodlights'),('Premier League','The summit')],
   cal='nigeria', first='Chinedu Emeka Tunde Segun Femi Ifeanyi Uche Kelechi Ahmed Musa Ibrahim Samuel Daniel Victor Ademola Taiwo Kehinde Obinna Nnamdi Sadiq', last='Okafor Adeyemi Okonkwo Bello Eze Nwosu Ogunleye Abubakar Balogun Chukwu Danjuma Ibe Lawal Mohammed Nwankwo Obi Olawale Onuoha Usman Yusuf'),
 'australia': dict(name='Australia', flag='🇦🇺', color='#00843D', cname='Wattle Green', order='given-family', de=False, lang='en',
   blurb='Opal towns, reef ports and harbour cities. The season runs through summer.', tiers=[('State League','The paddock'),('NPL','The hill'),('Championship','The lights'),('A-League','The summit')],
   cal='australia', first='Jack William Thomas Lachlan Riley Cooper Mitchell Liam Harrison Jayden Bailey Connor Ethan Hayden Kye Nathan Brodie Aiden Ryan Jordan', last='Smith Jones Williams Brown Wilson Taylor Johnson White Martin Anderson Thompson Nguyen Thomas Walker Harris Lee Ryan Robinson Kelly King'),
}
def eu(note): return {"model":"calendar-year","turn":"week","preseason":{"from":"06","to":"07","note":note},"league":{"from":"08","to":"05","matchdays":30,"format":"double-round-robin"},"windows":[{"name":"Summer","from":"06","to":"08"},{"name":"Winter","from":"01","to":"01"}],"internationalBreaks":["09","10","11","03"],"contractsExpire":"06-30","preContractFrom":"01-01","promotion":{"auto":2,"playoff":[3,6]},"relegation":{"auto":2},"weather":[{"kind":"rainySeason","months":["11","12","01","02"]}]}
CAL = {
 'europe': eu('Pre-season tour and friendlies in July'),
 'japan': {**eu('Training camp in Okinawa'), "windows":[{"name":"Summer","from":"06","to":"08"},{"name":"Winter","from":"01","to":"02"}], "weather":[{"kind":"snow","months":["12","01","02"],"tiers":[0,1]}]},
 'brazil': {"model":"calendar-year","turn":"week","preseason":{"from":"01","to":"03","note":"State championships fill January to March"},"league":{"from":"04","to":"12","matchdays":30,"format":"double-round-robin"},"windows":[{"name":"Primary","from":"01","to":"03"},{"name":"Mid-season","from":"07","to":"07"}],"internationalBreaks":["06","09","10","11"],"contractsExpire":"12-31","preContractFrom":"07-01","promotion":{"auto":4},"relegation":{"auto":4},"weather":[{"kind":"rainySeason","months":["12","01","02","03"]}]},
 'argentina': {"model":"calendar-year","turn":"week","preseason":{"from":"01","to":"01","note":"Summer friendlies on the coast"},"league":{"from":"02","to":"12","matchdays":30,"format":"double-round-robin"},"windows":[{"name":"Primary","from":"01","to":"02"},{"name":"Winter","from":"07","to":"07"}],"internationalBreaks":["03","06","09","10","11"],"contractsExpire":"12-31","preContractFrom":"07-01","promotion":{"auto":2},"relegation":{"auto":2}},
 'usa': {"model":"calendar-year","turn":"week","preseason":{"from":"01","to":"02","note":"Pre-season in Florida and Arizona"},"league":{"from":"03","to":"10","matchdays":30,"format":"double-round-robin"},"windows":[{"name":"Primary","from":"01","to":"04"},{"name":"Secondary","from":"07","to":"08"}],"internationalBreaks":["06","09","10"],"contractsExpire":"12-31","preContractFrom":"07-01","promotion":{"auto":2},"relegation":{"auto":2,"note":"Real US soccer has no promotion; Touchline adds a pyramid."}},
 'mexico': {"model":"two-tournaments","turn":"week","preseason":{"from":"06","to":"06","note":"A short pre-season, often in the US"},"tournaments":[{"name":"Apertura","from":"07","to":"12","regular":{"matchdays":15,"format":"single-round-robin"},"playoff":{"qualify":8,"format":"cuadrangulares","groups":2,"groupMatchdays":6,"final":"two-legged"}},{"name":"Clausura","from":"01","to":"05","regular":{"matchdays":15,"format":"single-round-robin"},"playoff":{"qualify":8,"format":"cuadrangulares","groups":2,"groupMatchdays":6,"final":"two-legged"}}],"windows":[{"name":"Summer","from":"06","to":"07"},{"name":"Winter","from":"12","to":"01"}],"internationalBreaks":["09","10","03"],"contractsExpire":"06-30","preContractFrom":"01-01","promotion":{"auto":2,"table":"combined-annual"},"relegation":{"auto":2,"table":"combined-annual","note":"Real Liga MX plays a knockout liguilla; Touchline uses the group format."},"weather":[{"kind":"altitude","minAltitudeM":2000}]},
 'nigeria': {"model":"calendar-year","turn":"week","preseason":{"from":"08","to":"09","note":"Pre-season tournaments in the south-west"},"league":{"from":"10","to":"06","matchdays":30,"format":"double-round-robin"},"windows":[{"name":"Primary","from":"08","to":"10"},{"name":"Mid-season","from":"01","to":"01"}],"internationalBreaks":["11","03"],"contractsExpire":"07-31","preContractFrom":"01-01","promotion":{"auto":3},"relegation":{"auto":3},"weather":[{"kind":"rainySeason","months":["10","04","05","06"]}]},
 'australia': {"model":"calendar-year","turn":"week","preseason":{"from":"08","to":"09","note":"Pre-season cup in the winter"},"league":{"from":"10","to":"05","matchdays":30,"format":"double-round-robin"},"windows":[{"name":"Primary","from":"07","to":"09"},{"name":"January","from":"01","to":"01"}],"internationalBreaks":["11","03"],"contractsExpire":"06-30","preContractFrom":"01-01","promotion":{"auto":2},"relegation":{"auto":2,"note":"The real A-League is closed; Touchline adds a pyramid."}},
}
KITPOOL = {"red":"#D2102E","navy":"#0A2463","sky":"#7BC4F0","white":"#F4F1E8","black":"#111111","gold":"#F2B33D","green":"#1E8A4C","orange":"#FF7A1F","claret":"#7A1F3D","royal":"#2346C4","yellow":"#FFD23F","teal":"#0F9AA8","purple":"#5B2A86","grey":"#8A8F98","lime":"#A7D93C","pink":"#F27BAF"}
CRESTS = ['shield','plate','medallion','roundel','diamond']
def strip(s): return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')
def h(s): return int(hashlib.md5(s.encode()).hexdigest(), 16)
def code(town, used):
    t = re.sub(r'[^A-Z]', '', strip(town).upper())
    cands = [t[:3]] + [t[0] + t[i] + t[j] for i in range(1, len(t)) for j in range(i + 1, len(t))]
    for c in cands:
        if len(c) == 3 and c not in used: used.add(c); return c
    i = 0
    while True:
        c = (t[:2] + str(i))[:3]
        if c not in used: used.add(c); return c
        i += 1
keys = list(KITPOOL)
for nid, m in META.items():
    used, clubs = set(), []
    for tier, block in enumerate(wt.T[nid]):
        lines = [l for l in block.strip().split('\n') if l.strip()]
        assert len(lines) == 16, (nid, tier, len(lines))
        for line in lines:
            town, region, word, hook = [x.strip() for x in line.split('|')]
            if (nid, town) in TOWNFIX: town, region = TOWNFIX[(nid, town)]
            word = FIX.get((nid, town), word)
            k1 = keys[h(nid + town) % len(keys)]; k2 = keys[h(town + nid + 'x') % len(keys)]
            if k2 == k1 or (k1 in ('white','yellow','gold','lime','sky') and k2 in ('white','yellow','gold','lime','sky')): k2 = 'black' if k1 in ('white','yellow','gold','lime','sky','pink','orange') else 'white'
            name = f'{word} de {town}' if m['de'] else f'{town} {word}'
            slug = re.sub(r'[^a-z0-9]+', '-', strip(town).lower()).strip('-')
            clubs.append({"id": f"{nid[:2]}-{slug}", "code": code(town, used), "town": town, "region": region, "tier": tier, "name": name, "hook": hook, "crest": CRESTS[h(town) % 5], "kit": [KITPOOL[k1], KITPOOL[k2]], "kitKeys": [k1, k2]})
    assert len({c['id'] for c in clubs}) == 64, nid
    first, last = m['first'].split(), m['last'].split()
    # surnames with particles ("de Jong") are kept whole
    if nid == 'netherlands': last = re.findall(r'(?:de |van den |van )?[A-Z][a-zé]+', m['last'])
    top = [c for c in clubs if c['tier'] == 3]
    stars = [{"first": first[(i * 7) % len(first)], "last": last[(i * 11 + 3) % len(last)], "nick": top[i]['name'].split(' de ')[0] if m['de'] else top[i]['name'].replace(top[i]['town'], '').strip(), "pos": ['FWD','MID','DEF','GK','FWD','MID'][i], "ovr": 92 - i, "age": 24 + (i * 3) % 9, "club": top[i]['id']} for i in range(6)]
    D['nations'][nid] = {"id": nid, "name": m['name'], "flag": m['flag'], "nationColor": m['color'], "nationColorName": m['cname'], "good": "#43EE96", "nameOrder": m['order'], "clubFormat": "{Hook} de {Town}" if m['de'] else "{Town} {Hook}",
        "blurb": m['blurb'], "leagueSize": 16, "startable": False, "lang": m['lang'],
        "tiers": [{"index": i, "name": n, "local": None, "note": note} for i, (n, note) in enumerate(m['tiers'])], "calendar": CAL[m['cal']], "kitPool": KITPOOL, "reservedColorways": {}, "starters": [],
        "names": ({"family": last, "given": first, "shirt": "initials-family"} if m["order"] == "family-given" else {"first": first, "last": last}), "stars": stars, "clubs": clubs}
for k in ['norway','colombia','korea']: D['nations'][k]['startable'] = True
json.dump(D, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(D['nations']), 'nations:', ', '.join(D['nations']))
