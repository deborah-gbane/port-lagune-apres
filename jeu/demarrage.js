// Page du jeu : montre l'avancement jusqu'à ce que le jeu soit vraiment prêt.
// Sur iPhone et iPad, prépare les effets graphiques avant de lancer le moteur : lui les fait un par un en figeant la page une minute.
function preparer(engine) {
	const barre = document.getElementById('barre'), phrase = document.getElementById('phrase')
	const dire = (t, part) => { phrase.textContent = t; barre.style.transform = `scaleX(${part})` }
	const apple = matchMedia('(pointer: coarse)').matches && navigator.vendor.startsWith('Apple')
	let recu = 0, pret = apple ? 0 : 1 // parts de 0 à 1
	const avance = () => {
		const part = 0.9 * (apple ? (recu + pret) / 2 : recu)
		if (recu < 1) dire(`Téléchargement : ${Math.round(recu * 100)} %`, part)
		else if (pret < 1) dire(`Préparation des images : ${Math.round(pret * 100)} %`, part)
		else dire('Construction de la ville… L\'image peut rester figée une minute : ne recharge pas la page.', 0.95)
	}
	avance()
	// Le moteur fige la page dès son départ : on affiche d'abord la dernière étape
	const peindre = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)))

	async function programmes() {
		const { l, s, p } = await (await fetch('programmes.json')).json()
		const g = document.createElement('canvas').getContext('webgl2'), k = g.getExtension('KHR_parallel_shader_compile')
		const texte = s.map(x => x.map(i => l[i]).join('\n'))
		const lancer = ([v, f, noms, sorties]) => {
			const q = g.createProgram()
			for (const [t, i] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, texte[i]); g.compileShader(h); g.attachShader(q, h); g.deleteShader(h) }
			for (const [i, n] of noms) g.bindAttribLocation(q, i, n)
			if (sorties) g.transformFeedbackVaryings(q, ...sorties)
			g.linkProgram(q); return q
		}
		const fin = performance.now() + 180000; let i = 0, faits = 0, cours = []
		while (faits < p.length && !g.isContextLost() && performance.now() < fin) {
			while (cours.length < 8 && i < p.length) cours.push(lancer(p[i++]))
			await new Promise(r => setTimeout(r, 8))
			cours = cours.filter(q => {
				if (k && !g.getProgramParameter(q, k.COMPLETION_STATUS_KHR)) return true
				g.getProgramParameter(q, g.LINK_STATUS) // sans l'extension, attend la fin ici
				g.deleteProgram(q); faits++; return false
			})
			pret = faits / p.length; avance()
		}
		g.getExtension('WEBGL_lose_context')?.loseContext()
	}
	const effets = (apple ? programmes().catch(e => console.warn('préparation', e)) : Promise.resolve()).then(() => { pret = 1; avance() })

	// Marque laissée tant que le jeu n'est pas prêt : si on la retrouve, la page a été coupée en plein chargement
	const marque = { pose: () => { try { sessionStorage.setItem('essai', 1) } catch {} }, ote: () => { try { sessionStorage.removeItem('essai') } catch {} }, vue: () => { try { return sessionStorage.getItem('essai') } catch {} } }
	if (apple && marque.vue()) document.querySelector('#attente small').textContent = "Le dernier chargement s'est arrêté avant la fin. Ferme les autres onglets et les autres applications, puis laisse cette page ouverte."
	marque.pose(); addEventListener('pagehide', marque.ote)

	const init = engine.init.bind(engine), lance = engine.startGame.bind(engine)
	engine.init = b => Promise.all([init(b), effets]).then(([r]) => r)
	const demarre = engine.start.bind(engine)
	engine.start = async o => { recu = 1; avance(); await peindre(); return demarre(o) }
	engine.startGame = o => new Promise((ok, non) => {
		// Sans cela, un moteur refusé par le téléphone laisse l'écran bloqué à 100 %
		addEventListener('unhandledrejection', e => { marque.ote(); non(`Le jeu n'a pas pu démarrer sur cet appareil.\nFerme les autres onglets, puis recharge la page.\n(${e.reason?.message ?? e.reason})`) })
		document.getElementById('canvas').addEventListener('webglcontextlost', () => non("Le téléphone a manqué de mémoire pour les images.\nFerme les autres onglets, puis recharge la page."))
		lance({
			...o,
			onProgress: (a, t) => { if (t > 0) { recu = Math.min(1, a / t); avance() } },
			onPrint: (...a) => {
				console.log(...a)
				const ville = /^Ville : (\d+)/.exec(a.join(' ')); if (ville) dire(`Construction de la ville : ${ville[1]} %`, 0.9 + ville[1] / 1000)
				if (a.join(' ').includes('Port-Lagune prêt')) { marque.ote(); ok() }
			},
		}).catch(non)
	})
}
