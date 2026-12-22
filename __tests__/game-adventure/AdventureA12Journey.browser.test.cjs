const journey = require('./expeditionJourney.cjs')
journey('Trono Infernal','76',6)
journey('Necrópole',process.env.LOCAL_SIGNAL?'2071':'47279',4)
