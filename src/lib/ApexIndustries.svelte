<script lang="ts">
	import { onMount } from "svelte";
	import { fade, scale } from "svelte/transition";
	import Instructions from "./Instructions.svelte";
	import ShareButton from "./ShareButton.svelte";
	import { formatShareCard } from "./share";

	let { registerActions = (actions: any) => {}, onBack = () => {} } =
		$props();

	let instructions: ReturnType<typeof Instructions> | null = $state(null);

	// Game Constants
	const TOTAL_TURNS = 6;
	const INITIAL_CASH = 50000.00;
	const BASE_COST = 5.00;
	const BASE_REPUTATION = 5.0;
	const UNITS_PER_EMPLOYEE = 10;

	// Player inputs (5 per turn)
	let price = $state(18.00);
	let quality = $state(5);
	let marketing = $state(300);
	let productionQuantity = $state(100);
	let employeePay = $state(80);
	let qualitySpending = $state(5000);
	let previousQuality = $state(5);
	let previousMarketShare = $state(0.25);
	let inventoryQuality = $state(5);

	let previousPrice = $state(18.00);
	let previousQualitySpending = $state(5000);
	let previousMarketing = $state(300);
	let previousProductionQuantity = $state(100);
	let previousEmployeePay = $state(80);
	let payHistory = $state([80, 80, 80]);
	let reputationInputEffect = $state(0);
	let pendingReputationEffect = $state(0);

	// Input options
	const priceOptions = Array.from({ length: 21 }, (_, i) => i + 5);
	const qualitySpendingOptions = Array.from({ length: 161 }, (_, i) => i * 100);
	const marketingOptions = Array.from({ length: 51 }, (_, i) => i * 100);
	const productionOptions = [50, 100, 150, 200, 300, 500];
	const payOptions = Array.from({ length: 16 }, (_, i) => 50 + i * 10);

	// Hidden state variables
	let cash = $state(INITIAL_CASH);
	let reputation = $state(BASE_REPUTATION);
	let productionEfficiency = $state(1.0);
	let inventory = $state(100);
	let marketDemand = $state(500);
	let marketShare = $state(0.25);
	let lastPotentialDemand = $state(0);
	let productionDisrupted = $state(false);
	let playerTeam = $state("");

	// AI Competitors (3 competitors with names)
	type AICompetitor = {
		name: string;
		price: number;
		quality: number;
		qualitySpending: number;
		previousQuality: number;
		marketing: number;
		production: number;
		employeePay: number;
		cash: number;
		reputation: number;
		productionEfficiency: number;
		inventory: number;
		inventoryQuality: number;
		payHistory: number[];
		reputationInputEffect: number;
		pendingReputationEffect: number;
	};

	const allTeams = ["Alpha", "Beta", "Gamma", "Delta"];
	const teamColors = ["#3b82f6", "#ef4444", "#10b981", "#f59e0b"];

	let aiCompetitors = $state<AICompetitor[]>([]);

	function initializeTeams(): void {
		// Randomly assign player a team
		const shuffledTeams = [...allTeams].sort(() => Math.random() - 0.5);
		playerTeam = shuffledTeams[0];
		const aiTeamNames = shuffledTeams.slice(1);

		// Initialize AI competitors
		aiCompetitors = aiTeamNames.map(name => ({
			name,
			price: 18.00,
			quality: 5,
			qualitySpending: 5000,
			previousQuality: 5,
			marketing: 300,
			production: 100,
			employeePay: 80,
			cash: INITIAL_CASH,
			reputation: BASE_REPUTATION,
			productionEfficiency: 1.0,
			inventory: 100,
			inventoryQuality: 5,
			payHistory: [80, 80, 80],
			reputationInputEffect: 0,
			pendingReputationEffect: 0
		}));
	}

	// Initialize teams on mount
	onMount(() => {
		initializeTeams();
	});

	// Turn tracking
	let currentTurn = $state(1);
	let showResults = $state(false);
	let gameOver = $state(false);

	// Tab state
	let activeTab = $state("game");
	let activeChart = $state("quality");

	// Results
	let demandScore = $state(0);
	let unitCost = $state(0);
	let unitsSold = $state(0);
	let revenue = $state(0);
	let costs = $state(0);
	let profit = $state(0);
	let feedback = $state("");
	// Customer segments — normal distribution of quality preferences.
	// Each segment has its own willingness-to-pay (correlated with quality preference).
	type CustomerSegment = { name: string; qualityPreference: number; willingnessToPay: number; weight: number };
	const BASE_SEGMENTS: CustomerSegment[] = [
		{ name: "Bargain hunters", qualityPreference: 2,   willingnessToPay: 8,  weight: 0.15 },
		{ name: "Value seekers",  qualityPreference: 4,   willingnessToPay: 12, weight: 0.25 },
		{ name: "Mainstream",     qualityPreference: 5.5, willingnessToPay: 16, weight: 0.30 },
		{ name: "Premium",        qualityPreference: 7,   willingnessToPay: 20, weight: 0.20 },
		{ name: "Luxury",         qualityPreference: 8.5, willingnessToPay: 25, weight: 0.10 }
	];
	let segments = $state<CustomerSegment[]>(BASE_SEGMENTS.map(s => ({ ...s })));
	let priceSensitivity = $state(1.0); // dynamic — varies round to round

	let history = $state<Array<{
		turn: number,
		cash: number,
		marketShare: number,
		reputation: number,
		profit: number,
		teams: Array<{
			name: string,
			quality: number,
			price: number,
			marketShare: number,
			employeePay: number
		}>
	}>>([]);

	// Core equations

	function updateMarketPreference(): void {
		// Drift each segment's weight slightly (some quarters more bargain hunters, others more luxury)
		const drifted = segments.map(s => ({
			...s,
			weight: Math.max(0.03, s.weight * (0.85 + Math.random() * 0.3))
		}));
		const total = drifted.reduce((sum, s) => sum + s.weight, 0);
		segments = drifted.map(s => ({ ...s, weight: s.weight / total }));

		// Price sensitivity wobbles: some rounds people are pickier about price (1.5x), others not (0.6x)
		priceSensitivity = Math.max(0.5, Math.min(1.8, priceSensitivity * (0.85 + Math.random() * 0.3)));
	}

	function calculateDemandScore(
		company: { price: number; quality: number; marketing: number; reputation: number; employeePay: number },
		demandNoise: number
	): number {
		const payQualityAdjustment = ((company.employeePay - 80) / 80) * 0.5;
		const effectiveQuality = Math.max(1, company.quality + payQualityAdjustment);
		const marketingBoost = Math.sqrt(1 + company.marketing / 1000);

		// Each segment evaluates the offer independently:
		// - Quality fit: gaussian penalty for distance from segment's preferred quality
		// - Price fit: exponential penalty when price exceeds willingness-to-pay
		const sigma = 1.6; // quality-preference tolerance
		let segmentScore = 0;
		for (const seg of segments) {
			const qualityFit = Math.exp(-Math.pow(effectiveQuality - seg.qualityPreference, 2) / (2 * sigma * sigma));
			const priceOverWTP = Math.max(0, company.price - seg.willingnessToPay);
			const pricePenalty = Math.exp(-priceSensitivity * priceOverWTP / 4);
			// Cheap-bonus: at-or-below WTP gets a small lift scaled by sensitivity
			const priceBonus = company.price < seg.willingnessToPay
				? 1 + 0.05 * priceSensitivity * (seg.willingnessToPay - company.price) / seg.willingnessToPay
				: 1;
			segmentScore += seg.weight * qualityFit * pricePenalty * priceBonus;
		}

		const reputationFactor = Math.sqrt(1 + 0.15 * company.reputation);

		return Math.max(0.001, segmentScore * marketingBoost * reputationFactor * demandNoise);
	}

	function calculateUnitCost(q: number, pay: number): number {
		const B = BASE_COST;
		const E = pay / 100;

		return Math.max(2, B + 0.4 * q - 0.35 * E);
	}

	function calculateEmployeeCount(units: number): number {
		return Math.max(1, Math.ceil(units / UNITS_PER_EMPLOYEE));
	}

	function calculateLaborCost(units: number, payPerEmployee: number): number {
		const employeeCount = calculateEmployeeCount(units);
		return employeeCount * payPerEmployee;
	}

	function calculateQualityFromSpending(spending: number, prevQuality: number): number {
		const normalizedSpending = spending / 1000;

		// Sigmoid (S-curve): steep marginal gains in middle, flat at extremes
		const midpoint = 5;
		const steepness = 0.4;
		const spendingQuality = 1 + 8 / (1 + Math.exp(-steepness * (normalizedSpending - midpoint)));

		const persistenceWeight = 0.4;
		const spendingWeight = 1 - persistenceWeight;

		const blendedQuality = persistenceWeight * prevQuality + spendingWeight * spendingQuality;

		return Math.max(1, Math.min(9, blendedQuality));
	}

	function computeReputationInputEffect(marketingSpend: number, pay: number): number {
		const baselineMarketing = 300;
		const baselinePay = 80;
		const marketingEffect =
			1.8 * (Math.log1p(marketingSpend / 400) - Math.log1p(baselineMarketing / 400));
		const payEffect = 0.03 * (pay - baselinePay);
		return marketingEffect + payEffect;
	}

	function computeEfficiencyTarget(currentPay: number, history: number[]): number {
		const averagePay = history.reduce((s, p) => s + p, 0) / history.length;
		
		// Volatility: penalty only if pay changes direction (whipsaw)
		let whipsawPenalty = 0;
		if (history.length >= 3) {
			const diff1 = history[0] - history[1];
			const diff2 = history[1] - history[2];
			if ((diff1 > 0 && diff2 < 0) || (diff1 < 0 && diff2 > 0)) {
				whipsawPenalty = Math.min(0.35, (Math.abs(diff1) + Math.abs(diff2)) / 120);
			}
		}
		
		// Center bonus/penalty around baseline 80
		const sustainedPayEffect = ((averagePay - 80) / 80) * 0.2;
		const currentPayEffect = ((currentPay - 80) / 80) * 0.1;
		
		return Math.max(0.7, Math.min(1.6, 1.0 + sustainedPayEffect + currentPayEffect - whipsawPenalty));
	}

	function updateReputation(): void {
		const currentInputEffect = computeReputationInputEffect(marketing, employeePay);
		const effectDelta = currentInputEffect - reputationInputEffect;
		const reputationDelta = 0.33 * effectDelta + pendingReputationEffect;

		reputation = Math.max(0, Math.min(10, reputation + reputationDelta));
		reputationInputEffect = currentInputEffect;
		pendingReputationEffect = 0.66 * effectDelta;
	}

	function updateProductionEfficiency(): void {
		const targetEfficiency = computeEfficiencyTarget(employeePay, payHistory);

		productionEfficiency = Math.max(
			0.7,
			Math.min(1.6, 0.7 * productionEfficiency + 0.3 * targetEfficiency)
		);
	}

	function clamp(val: number, min: number, max: number, fallback: number): number {
		const n = Number(val);
		if (!Number.isFinite(n)) return fallback;
		return Math.max(min, Math.min(max, n));
	}

	const safePrice = $derived(clamp(price, 5, 25, 18));
	const safeQualitySpending = $derived(clamp(qualitySpending, 0, 16000, 5000));
	const safeMarketing = $derived(clamp(marketing, 0, 5000, 300));
	const safeEmployeePay = $derived(clamp(employeePay, 50, 200, 80));

	function getTeamColor(teamName: string): string {
		const idx = allTeams.indexOf(teamName);
		return idx >= 0 ? teamColors[idx % teamColors.length] : "#3b82f6";
	}

	function simulateCompetitors(): void {
		// AI strategy: adjust each lever within realistic bounds
		aiCompetitors.forEach(ai => {
			const priceIndex = priceOptions.indexOf(ai.price);
			const spendingIndex = qualitySpendingOptions.indexOf(ai.qualitySpending);
			const marketingIndex = marketingOptions.indexOf(ai.marketing);
			const productionIndex = productionOptions.indexOf(ai.production);
			const payIndex = payOptions.indexOf(ai.employeePay);

			const priceMove = Math.floor(Math.random() * 3) - 1; // -1, 0, +1 ($1)
			const spendingMove = (Math.floor(Math.random() * 5) - 2) * 5; // -10..+10 ($500 steps)
			const marketingMove = (Math.floor(Math.random() * 5) - 2) * 3; // -6..+6 ($300 steps)
			const productionMove = Math.floor(Math.random() * 3) - 1;
			const payMove = Math.floor(Math.random() * 3) - 1; // -1, 0, +1 ($10)

			const newPriceIndex = Math.max(0, Math.min(priceOptions.length - 1, priceIndex + priceMove));
			const newSpendingIndex = Math.max(0, Math.min(qualitySpendingOptions.length - 1, spendingIndex + spendingMove));
			const newMarketingIndex = Math.max(0, Math.min(marketingOptions.length - 1, marketingIndex + marketingMove));
			const newProductionIndex = Math.max(0, Math.min(productionOptions.length - 1, productionIndex + productionMove));
			const newPayIndex = Math.max(0, Math.min(payOptions.length - 1, payIndex + payMove));

			ai.price = priceOptions[newPriceIndex];
			ai.qualitySpending = qualitySpendingOptions[newSpendingIndex];
			ai.marketing = marketingOptions[newMarketingIndex];
			ai.production = productionOptions[newProductionIndex];
			ai.employeePay = payOptions[newPayIndex];
		});
	}

	function executeAITurn(ai: AICompetitor, demandShareFraction: number, aiActualProduction: number): number {
		const aiUnitCost = calculateUnitCost(ai.quality, ai.employeePay);

		if (ai.inventory === 0) {
			ai.inventory = aiActualProduction;
			ai.inventoryQuality = ai.quality;
		} else {
			const totalUnits = ai.inventory + aiActualProduction;
			ai.inventoryQuality = totalUnits > 0
				? (ai.inventory * ai.inventoryQuality + aiActualProduction * ai.quality) / totalUnits
				: ai.quality;
			ai.inventory = totalUnits;
		}

		// Sales (AI gets their share of market demand)
		const aiActualDemand = Math.floor(marketDemand * demandShareFraction);
		const aiUnitsSold = Math.min(ai.inventory, aiActualDemand);
		ai.inventory -= aiUnitsSold;

		// Revenue and costs
		const aiRevenue = aiUnitsSold * ai.price;
		const aiEffectiveUnitsForCost = Math.floor(ai.production / ai.productionEfficiency);
		const aiProductionCost = aiEffectiveUnitsForCost * aiUnitCost;
		const aiMarketingCost = ai.marketing;
		const aiEmployeeCount = calculateEmployeeCount(ai.production);
		const aiLaborCost = aiEmployeeCount * ai.employeePay;
		const aiCosts = aiProductionCost + aiMarketingCost + aiLaborCost;
		const aiProfit = aiRevenue - aiCosts;
		ai.cash += aiProfit;

		// Reputation — based on marketing + pay and applied with a 1-quarter lag.
		const aiCurrentInputEffect = computeReputationInputEffect(ai.marketing, ai.employeePay);
		const aiEffectDelta = aiCurrentInputEffect - ai.reputationInputEffect;
		const aiReputationDelta = 0.33 * aiEffectDelta + ai.pendingReputationEffect;
		ai.reputation = Math.max(0, Math.min(10, ai.reputation + aiReputationDelta));
		ai.reputationInputEffect = aiCurrentInputEffect;
		ai.pendingReputationEffect = 0.66 * aiEffectDelta;

		const aiTargetEfficiency = computeEfficiencyTarget(ai.employeePay, ai.payHistory);
		ai.productionEfficiency = Math.max(
			0.7,
			Math.min(1.6, 0.7 * ai.productionEfficiency + 0.3 * aiTargetEfficiency)
		);

		ai.previousQuality = ai.quality;
		ai.payHistory = [ai.employeePay, ...ai.payHistory.slice(0, 2)];

		return aiUnitsSold;
	}

	function executeTurn(): void {
		// Clamp all player inputs
		price = Math.round(clamp(price, 5, 25, 18));
		qualitySpending = Math.round(clamp(qualitySpending, 0, 16000, 5000) / 100) * 100;
		marketing = Math.round(clamp(marketing, 0, 5000, 300) / 100) * 100;
		employeePay = Math.round(clamp(employeePay, 50, 200, 80) / 10) * 10;

		// Save previous input values
		previousPrice = price;
		previousQualitySpending = qualitySpending;
		previousMarketing = marketing;
		previousProductionQuantity = productionQuantity;
		previousEmployeePay = employeePay;

		const actualQuality = calculateQualityFromSpending(qualitySpending, previousQuality);
		quality = actualQuality;
		updateMarketPreference();

		// Compute AI quality and production for this turn BEFORE demand scoring so all teams are evaluated on the same quarter
		aiCompetitors.forEach(ai => {
			ai.quality = calculateQualityFromSpending(ai.qualitySpending, ai.previousQuality);
		});
		const aiActualProductions = aiCompetitors.map(ai => {
			let prod = ai.production;
			if (ai.employeePay < 100 && Math.random() < (100 - ai.employeePay) / 160) {
				prod = Math.floor(prod * (0.6 + Math.random() * 0.25));
			}
			return prod;
		});

		// Player production and blended inventory quality
		let actualProduction = productionQuantity;
		productionDisrupted = false;
		if (employeePay < 100 && Math.random() < (100 - employeePay) / 160) {
			actualProduction = Math.floor(actualProduction * (0.6 + Math.random() * 0.25));
			productionDisrupted = true;
		}

		const playerTotalAvailable = inventory + actualProduction;
		const playerBlendedQuality = playerTotalAvailable > 0
			? (inventory * inventoryQuality + actualProduction * quality) / playerTotalAvailable
			: quality;

		// Calculate demand scores to allocate potential demand from the market
		const playerDemandScore = calculateDemandScore(
			{ price, quality: playerBlendedQuality, marketing, reputation, employeePay },
			0.96 + Math.random() * 0.08
		);
		const aiDemandScores = aiCompetitors.map((ai, idx) => {
			const aiTotalAvailable = ai.inventory + aiActualProductions[idx];
			const aiBlendedQuality = aiTotalAvailable > 0
				? (ai.inventory * ai.inventoryQuality + aiActualProductions[idx] * ai.quality) / aiTotalAvailable
				: ai.quality;
			return calculateDemandScore(
				{
					price: ai.price,
					quality: aiBlendedQuality,
					marketing: ai.marketing,
					reputation: ai.reputation,
					employeePay: ai.employeePay
				},
				0.96 + Math.random() * 0.08
			);
		});
		const totalDemandScore = playerDemandScore + aiDemandScores.reduce((sum, score) => sum + score, 0);

		demandScore = playerDemandScore;

		// Demand share fractions (used to allocate potential buyers, NOT market share)
		const playerDemandFraction = totalDemandScore > 0 ? playerDemandScore / totalDemandScore : 0.25;
		const aiDemandFractions = aiDemandScores.map(score => (totalDemandScore > 0 ? score / totalDemandScore : 0.25));
		const playerPotentialDemand = Math.floor(marketDemand * playerDemandFraction);
		lastPotentialDemand = playerPotentialDemand;

		// Execute AI competitors for this quarter and capture their actual units sold
		const aiUnitsSoldArr = aiCompetitors.map((ai, index) =>
			executeAITurn(ai, aiDemandFractions[index], aiActualProductions[index])
		);

		// Update player inventory
		if (inventory === 0) {
			inventory = actualProduction;
			inventoryQuality = quality;
		} else {
			inventoryQuality = playerBlendedQuality;
			inventory = playerTotalAvailable;
		}

		// Sales
		const availableUnits = Math.min(inventory, playerPotentialDemand);
		unitsSold = availableUnits;
		inventory -= availableUnits;

		// Market share = actual units sold / total units sold by all teams
		const totalAIUnitsSold = aiUnitsSoldArr.reduce((sum, u) => sum + u, 0);
		const totalAllUnitsSold = unitsSold + totalAIUnitsSold;
		marketShare = totalAllUnitsSold > 0 ? unitsSold / totalAllUnitsSold : 0.25;
		const aiActualMarketShares = aiUnitsSoldArr.map(u => (totalAllUnitsSold > 0 ? u / totalAllUnitsSold : 0.25));

		// Revenue and costs
		revenue = unitsSold * price;
		unitCost = calculateUnitCost(quality, employeePay);
		const effectiveUnitsForCost = Math.floor(productionQuantity / productionEfficiency);
		const productionCost = effectiveUnitsForCost * unitCost;
		const marketingCost = marketing;
		const laborCost = calculateLaborCost(productionQuantity, employeePay);

		costs = productionCost + marketingCost + laborCost;
		profit = revenue - costs;
		cash += profit;

		// Update hidden state
		updateReputation();
		updateProductionEfficiency();
		simulateCompetitors();

		previousQuality = quality;
		previousMarketShare = marketShare;

		// Update pay history
		payHistory = [employeePay, ...payHistory.slice(0, 2)];

		// Generate feedback
		generateFeedback();

		// Update market demand: -1% to +9% per quarter
		const demandChangePercent = (Math.random() * 10 - 1) / 100; // -0.01 to 0.09
		marketDemand = Math.max(100, Math.round(marketDemand * (1 + demandChangePercent)));

		// Record history
		const teamSnapshots = [
			{ name: playerTeam, quality, price, marketShare, employeePay },
			...aiCompetitors.map((ai, index) => ({
				name: ai.name,
				quality: ai.quality,
				price: ai.price,
				marketShare: aiActualMarketShares[index],
				employeePay: ai.employeePay
			}))
		];

		history.push({
			turn: currentTurn,
			cash,
			marketShare,
			reputation,
			profit,
			teams: teamSnapshots
		});

		showResults = true;

		if (currentTurn >= TOTAL_TURNS) {
			gameOver = true;
		}
	}

	function generateFeedback(): void {
		const messages: string[] = [];

		if (productionDisrupted) messages.push("Labor dissatisfaction caused production slowdowns");

		// Calculate average competitor values
		const avgPrice = aiCompetitors.reduce((sum, ai) => sum + ai.price, 0) / aiCompetitors.length;
		const avgQuality = aiCompetitors.reduce((sum, ai) => sum + ai.quality, 0) / aiCompetitors.length;
		const avgMarketing = aiCompetitors.reduce((sum, ai) => sum + ai.marketing, 0) / aiCompetitors.length;

		if (marketShare < 0.3) messages.push("Struggling to compete in the market");
		else if (marketShare > 0.6) messages.push("Dominating market share!");

		if (price > avgPrice * 1.2) messages.push("Customers think you're overpriced");
		else if (price < avgPrice * 0.8) messages.push("Aggressive pricing strategy");

		if (quality < avgQuality - 2) messages.push("Quality concerns hurting reputation");
		else if (quality > avgQuality + 2) messages.push("Premium quality building brand loyalty");

		if (marketing < avgMarketing * 0.5) messages.push("Marketing budget too low");
		else if (marketing > avgMarketing * 2) messages.push("Heavy marketing spend");

		if (productionEfficiency < 1.1) messages.push("Low efficiency — higher production costs");
		else if (productionEfficiency > 1.3) messages.push("High efficiency — lower production costs");

		if (inventory > productionQuantity * 0.5) messages.push("Inventory building up");
		else if (lastPotentialDemand > 0 && unitsSold < lastPotentialDemand * 0.7) messages.push("Stockouts limiting sales");

		if (profit < 0) messages.push("Losses this turn");
		else if (profit > 5000) messages.push("Strong profitability");

		feedback = messages.length > 0
			? messages.slice(0, 2).join(". ")
			: "Steady quarter — monitor competitor moves and segment shifts.";
	}

	const plannedEmployeeCount = $derived(calculateEmployeeCount(productionQuantity));
	const projectedLaborCost = $derived(calculateLaborCost(productionQuantity, safeEmployeePay));
	const projectedQuality = $derived(calculateQualityFromSpending(safeQualitySpending, previousQuality));

	const averagePayHistory = $derived(payHistory.reduce((sum, pay) => sum + pay, 0) / payHistory.length);
	const projectedEfficiency = $derived(Math.max(0.7, Math.min(1.6, 0.7 * productionEfficiency + 0.3 * computeEfficiencyTarget(safeEmployeePay, payHistory))));

	const projectedUnitCost = $derived(calculateUnitCost(projectedQuality, safeEmployeePay));
	const projectedProductionCost = $derived(Math.floor(productionQuantity / productionEfficiency) * projectedUnitCost);
	const projectedTotalCost = $derived(projectedProductionCost + safeMarketing + projectedLaborCost);
	const projectedBreakeven = $derived(safePrice > 0 ? Math.ceil(projectedTotalCost / safePrice) : 0);

	const allTeamsSorted = $derived([playerTeam, ...aiCompetitors.map(ai => ai.name)].sort());
	const rankedTeams = $derived(
		[
			{ name: playerTeam, cash, isPlayer: true },
			...aiCompetitors.map(ai => ({ name: ai.name, cash: ai.cash, isPlayer: false }))
		].sort((a, b) => b.cash - a.cash)
	);
	const playerRank = $derived(rankedTeams.findIndex(t => t.isPlayer) + 1);
	const maxAbsProfit = $derived(
		Math.max(
			1000,
			Math.abs(cash - INITIAL_CASH),
			...aiCompetitors.map(ai => Math.abs(ai.cash - INITIAL_CASH))
		)
	);
	const hasNegativeProfit = $derived(
		cash - INITIAL_CASH < 0 || aiCompetitors.some(ai => ai.cash - INITIAL_CASH < 0)
	);
	const profitZeroY = $derived(hasNegativeProfit ? 115 : 175);
	const profitMaxBarSpan = $derived(hasNegativeProfit ? 75 : 145);
	const maxCashChart = $derived(
		Math.max(10000, cash, ...aiCompetitors.map(ai => ai.cash))
	);

	function dumpInventory(): void {
		inventory = 0;
		inventoryQuality = 5;
	}

	function nextTurn(): void {
		currentTurn++;
		showResults = false;
	}

	function resetGame(): void {
		currentTurn = 1;
		cash = INITIAL_CASH;
		reputation = BASE_REPUTATION;
		productionEfficiency = 1.0;
		inventory = 100;
		inventoryQuality = 5;
		marketDemand = 500;
		marketShare = 0.25;
		lastPotentialDemand = 0;
		productionDisrupted = false;

		price = 18.00;
		quality = 5;
		qualitySpending = 5000;
		previousQuality = 5;
		previousMarketShare = 0.25;
		marketing = 300;
		productionQuantity = 100;
		employeePay = 80;

		previousPrice = 18.00;
		previousQualitySpending = 5000;
		previousMarketing = 300;
		previousProductionQuantity = 100;
		previousEmployeePay = 80;
		payHistory = [80, 80, 80];
		reputationInputEffect = 0;
		pendingReputationEffect = 0;
		segments = BASE_SEGMENTS.map(s => ({ ...s }));
		priceSensitivity = 1.0;

		// Reinitialize teams
		initializeTeams();

		showResults = false;
		gameOver = false;
		history = [];
		activeTab = "game";
		activeChart = "quality";
	}

	function formatMoney(value: number): string {
		return value.toFixed(2);
	}

	function formatPercent(value: number): string {
		return (value * 100).toFixed(1) + "%";
	}

	function getShareText() {
		const totalProfit = cash - INITIAL_CASH;
		const strip = history
			.map((h) => (h.profit > 0 ? "🟩" : h.profit < 0 ? "🟥" : "🟨"))
			.join("");
		return formatShareCard({
			gameId: "apexindustries",
			header: `🏭 Apex Industries — #${playerRank} Finish${playerRank === 1 ? " 🏆" : ""}`,
			lines: [
				`Profit: $${formatMoney(totalProfit)} • Share: ${formatPercent(marketShare)} • Rep: ${reputation.toFixed(2)}`,
				strip || "🏭🏭🏭🏭🏭🏭"
			]
		});
	}

	onMount(() => {
		registerActions({
			restart: resetGame,
			newShuffle: resetGame,
			help: () => instructions?.open(),
			share: () => (gameOver ? getShareText() : ""),
		});
	});
</script>

<div class="apex-container">
	<Instructions bind:this={instructions} gameId="apexindustries" title="Apex Industries">
		<p>Compete against three AI corporations across <strong>6 quarters</strong> to build the most cash and market share.</p>
		<ul>
			<li><strong>Price ($5–$25):</strong> Balance profit margin against customer willingness-to-pay across market segments.</li>
			<li><strong>Quality Spending ($0–$16,000):</strong> Raises product quality and builds long-term brand reputation.</li>
			<li><strong>Marketing ($0–$5,000):</strong> Drives immediate quarter demand and strengthens brand awareness.</li>
			<li><strong>Production &amp; Inventory:</strong> Match output to projected demand. Dumping old inventory clears lower-quality stock.</li>
			<li><strong>Employee Pay ($50–$200):</strong> Higher, steady wages boost factory efficiency and prevent labor slowdowns.</li>
		</ul>
		<p>Check the <strong>Projections</strong> and <strong>Competitors</strong> tabs before locking in each quarter!</p>
	</Instructions>

	<div class="header">
		<div class="turn-badge">Quarter {currentTurn}/{TOTAL_TURNS}</div>
		<h1><span class="team-dot" style="background: {getTeamColor(playerTeam)}"></span>Team {playerTeam}</h1>
	</div>

	<!-- Tab Navigation -->
	<div class="tab-nav">
		<button class="tab-btn" class:active={activeTab === "game"} onclick={() => activeTab = "game"}>Inputs</button>
		<button class="tab-btn" class:active={activeTab === "market"} onclick={() => activeTab = "market"}>Projections</button>
		<button class="tab-btn" class:active={activeTab === "results"} onclick={() => activeTab = "results"}>Results</button>
		<button class="tab-btn" class:active={activeTab === "competitor"} onclick={() => activeTab = "competitor"}>Competitors</button>
	</div>

	{#if activeTab === "game" && !showResults && !gameOver}
	<div class="game-viewport">
		<div class="stats-panel">
			<div class="stat">
				<span class="label">Cash</span>
				<span class="value">${formatMoney(cash)}</span>
			</div>
			<div class="stat">
				<span class="label">Market Share</span>
				<span class="value">{formatPercent(marketShare)}</span>
			</div>
			<div class="stat">
				<span class="label">Reputation</span>
				<span class="value">{reputation.toFixed(2)}</span>
			</div>
			{#if currentTurn > 1}
				<div class="stat">
					<span class="label">Last Sales</span>
					<span class="value">{unitsSold}</span>
				</div>
			{/if}
			<div class="stat">
				<span class="label">Inventory</span>
				<span class="value">{inventory}</span>
			</div>
		</div>

		<div class="inputs-panel">
			<h3>Your Strategy</h3>
			<div class="input-grid">
				<div class="input-group">
					<div class="input-label-row">
						<label for="price">Price</label>
						<span class="input-current">${safePrice.toFixed(2)}</span>
					</div>
					<input type="range" class="slider" min="5" max="25" step="1" bind:value={price} aria-label="Price slider" />
					<input type="number" id="price" bind:value={price} min="5" max="25" step="1" />
					<div class="input-preview">
						<span class="preview-label">Change:</span>
						<span class="preview-value">${previousPrice.toFixed(2)} → ${safePrice.toFixed(2)}</span>
					</div>
				</div>
				<div class="input-group">
					<div class="input-label-row">
						<label for="quality">Quality Spending</label>
						<span class="input-current">${safeQualitySpending.toLocaleString()}</span>
					</div>
					<input type="range" class="slider" min="0" max="16000" step="100" bind:value={qualitySpending} aria-label="Quality spending slider" />
					<input type="number" id="quality" bind:value={qualitySpending} min="0" max="16000" step="100" />
					<div class="quality-preview">
						<span class="quality-label">Resulting Quality:</span>
						<span class="quality-value">{previousQuality.toFixed(2)} → {projectedQuality.toFixed(2)}</span>
					</div>
				</div>
				<div class="input-group">
					<div class="input-label-row">
						<label for="marketing">Marketing</label>
						<span class="input-current">${safeMarketing.toLocaleString()}</span>
					</div>
					<input type="range" class="slider" min="0" max="5000" step="100" bind:value={marketing} aria-label="Marketing slider" />
					<input type="number" id="marketing" bind:value={marketing} min="0" max="5000" step="100" />
					<div class="input-preview">
						<span class="preview-label">Change:</span>
						<span class="preview-value">${previousMarketing} → ${safeMarketing}</span>
					</div>
				</div>
				<div class="input-group">
					<label for="production">Production</label>
					<select id="production" bind:value={productionQuantity}>
						{#each productionOptions as option}
							<option value={option}>{option} units</option>
						{/each}
					</select>
					<div class="inventory-preview">
						<span class="inventory-label">Current Inventory:</span>
						<span class="inventory-value">{inventory} units @ {inventoryQuality.toFixed(2)}</span>
					</div>
					{#if inventory > 0}
						<button class="dump-btn" onclick={dumpInventory}>Dump Inventory</button>
					{/if}
				</div>
				<div class="input-group input-group-wide">
					<div class="input-label-row">
						<label for="pay">Employee Pay</label>
						<span class="input-current">${safeEmployeePay}/worker ({plannedEmployeeCount} workers)</span>
					</div>
					<input type="range" class="slider" min="50" max="200" step="10" bind:value={employeePay} aria-label="Employee pay slider" />
					<input type="number" id="pay" bind:value={employeePay} min="50" max="200" step="10" />
					<div class="efficiency-preview">
						<span class="efficiency-label">Efficiency (avg pay: ${averagePayHistory.toFixed(0)}):</span>
						<span class="efficiency-value">{productionEfficiency.toFixed(2)} → {projectedEfficiency.toFixed(2)}</span>
					</div>
				</div>
			</div>
		</div>

		<div class="projections-panel">
			<h3>Quarter Projections</h3>
			<div class="projection-grid">
				<div class="projection-item">
					<span class="projection-label">Unit Cost</span>
					<span class="projection-value">${projectedUnitCost.toFixed(2)}</span>
				</div>
				<div class="projection-item">
					<span class="projection-label">Production Cost</span>
					<span class="projection-value">${formatMoney(projectedProductionCost)}</span>
				</div>
				<div class="projection-item">
					<span class="projection-label">Marketing Cost</span>
					<span class="projection-value">${formatMoney(safeMarketing)}</span>
				</div>
				<div class="projection-item">
					<span class="projection-label">Labor Cost</span>
					<span class="projection-value">${formatMoney(projectedLaborCost)}</span>
				</div>
				<div class="projection-item total">
					<span class="projection-label">Total Cost</span>
					<span class="projection-value">${formatMoney(projectedTotalCost)}</span>
				</div>
				<div class="projection-item breakeven">
					<span class="projection-label">Breakeven Sales</span>
					<span class="projection-value">{projectedBreakeven} units</span>
				</div>
			</div>
		</div>

		<div class="competitor-panel">
			<h3>Competitors (Average)</h3>
			<table class="competitor-table">
				<tbody>
					<tr>
						<td>Price</td>
						<td>${(aiCompetitors.reduce((sum, ai) => sum + ai.price, 0) / Math.max(1, aiCompetitors.length)).toFixed(2)}</td>
					</tr>
					<tr>
						<td>Quality</td>
						<td>{(aiCompetitors.reduce((sum, ai) => sum + ai.quality, 0) / Math.max(1, aiCompetitors.length)).toFixed(1)}</td>
					</tr>
					<tr>
						<td>Marketing</td>
						<td>${(aiCompetitors.reduce((sum, ai) => sum + ai.marketing, 0) / Math.max(1, aiCompetitors.length)).toFixed(0)}</td>
					</tr>
				</tbody>
			</table>
		</div>

		<button class="btn execute-btn" onclick={executeTurn}>Execute Quarter</button>
	</div>
{:else if activeTab === "game" && showResults && !gameOver}
	<div class="results-panel">
		<h2>Quarter {currentTurn} Results</h2>
		<div class="feedback-message">{feedback}</div>
		<div class="results-stats">
			<div class="result">
				<span class="label">Market Share</span>
				<span class="value">{formatPercent(marketShare)}</span>
			</div>
			<div class="result">
				<span class="label">Units Sold</span>
				<span class="value">{unitsSold}</span>
			</div>
			<div class="result">
				<span class="label">Inventory</span>
				<span class="value">{inventory} units</span>
			</div>
			<div class="result">
				<span class="label">Revenue</span>
				<span class="value" class:positive={revenue > 0}>${formatMoney(revenue)}</span>
			</div>
			<div class="result">
				<span class="label">Costs</span>
				<span class="value negative">${formatMoney(costs)}</span>
			</div>
			<div class="result">
				<span class="label">Profit</span>
				<span class="value" class:positive={profit >= 0} class:negative={profit < 0}>
					${formatMoney(profit)}
				</span>
			</div>
			<div class="result">
				<span class="label">Cash</span>
				<span class="value">${formatMoney(cash)}</span>
			</div>
		</div>
		<div class="market-share-arrow">
			{#if marketShare > previousMarketShare}
				<span class="arrow up">↑</span>
				<span>Gaining market share</span>
			{:else if marketShare < previousMarketShare}
				<span class="arrow down">↓</span>
				<span>Losing market share</span>
			{:else}
				<span class="arrow stable">→</span>
				<span>Market share stable</span>
			{/if}
		</div>
		<button class="btn next-btn" onclick={nextTurn}>Next Quarter →</button>
	</div>
{:else if activeTab === "game" && gameOver}
	<div class="game-over-panel">
		<h2>{playerRank === 1 ? "🏆 1st Place — Market Leader!" : `Quarter ${TOTAL_TURNS} Complete — #${playerRank} Finish`}</h2>
		<div class="final-stats">
			<div class="final-stat">
				<span class="label">Final Cash</span>
				<span class="value">${formatMoney(cash)}</span>
			</div>
			<div class="final-stat">
				<span class="label">Total Profit</span>
				<span class="value" class:positive={cash - INITIAL_CASH >= 0} class:negative={cash - INITIAL_CASH < 0}>
					${formatMoney(cash - INITIAL_CASH)}
				</span>
			</div>
			<div class="final-stat">
				<span class="label">Final Market Share</span>
				<span class="value">{formatPercent(marketShare)}</span>
			</div>
			<div class="final-stat">
				<span class="label">Final Reputation</span>
				<span class="value">{reputation.toFixed(2)}</span>
			</div>
		</div>
		<div class="history">
			<h3>Performance History</h3>
			<div class="history-list">
				{#each history as entry}
					<div class="history-entry">
						<span>Quarter {entry.turn}</span>
						<span>{formatPercent(entry.marketShare)}</span>
						<span class:positive={entry.profit >= 0} class:negative={entry.profit < 0}
							>${formatMoney(entry.profit)}</span
						>
					</div>
				{/each}
			</div>
		</div>

		<div class="final-charts">
			<h3>Final Results by Team</h3>
			<div class="chart-grid">
				<div class="chart-card">
					<h4>Total Profit</h4>
					<svg viewBox="0 0 400 200" class="bar-chart">
						<line x1="40" y1={profitZeroY} x2="380" y2={profitZeroY} stroke="var(--chart-baseline)" stroke-width="1" />
						{#each allTeamsSorted as teamName, teamIndex}
							{@const isPlayer = teamName === playerTeam}
							{@const aiIndex = aiCompetitors.findIndex(ai => ai.name === teamName)}
							{@const teamCash = isPlayer ? cash : aiCompetitors[aiIndex].cash}
							{@const teamProfit = teamCash - INITIAL_CASH}
							{@const barHeight = Math.max(2, (Math.abs(teamProfit) / maxAbsProfit) * profitMaxBarSpan)}
							{@const barX = 60 + teamIndex * 70}
							{@const barY = teamProfit >= 0 ? profitZeroY - barHeight : profitZeroY}
							<rect x={barX} y={barY} width="50" height={barHeight} fill={teamProfit >= 0 ? getTeamColor(teamName) : '#ef4444'} rx="4" />
							{#if isPlayer}
								<rect x={barX - 2} y={barY - 2} width="54" height={barHeight + 4} fill="none" stroke="var(--chart-stroke-player)" stroke-width="2" rx="6" />
							{/if}
							<text x={barX + 25} y={teamProfit >= 0 ? barY - 6 : barY + barHeight + 12} text-anchor="middle" fill="var(--chart-text)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>${(teamProfit / 1000).toFixed(1)}k</text>
							<text x={barX + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>{teamName}{isPlayer ? " ★" : ""}</text>
						{/each}
					</svg>
				</div>
				<div class="chart-card">
					<h4>Final Cash</h4>
					<svg viewBox="0 0 400 200" class="bar-chart">
						<line x1="40" y1="175" x2="380" y2="175" stroke="var(--chart-baseline)" stroke-width="1" />
						{#each allTeamsSorted as teamName, teamIndex}
							{@const isPlayer = teamName === playerTeam}
							{@const aiIndex = aiCompetitors.findIndex(ai => ai.name === teamName)}
							{@const teamCash = isPlayer ? cash : aiCompetitors[aiIndex].cash}
							{@const barHeight = Math.max(2, (Math.max(0, teamCash) / maxCashChart) * 145)}
							{@const barX = 60 + teamIndex * 70}
							<rect x={barX} y={175 - barHeight} width="50" height={barHeight} fill={getTeamColor(teamName)} rx="4" />
							{#if isPlayer}
								<rect x={barX - 2} y={175 - barHeight - 2} width="54" height={barHeight + 4} fill="none" stroke="var(--chart-stroke-player)" stroke-width="2" rx="6" />
							{/if}
							<text x={barX + 25} y={175 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>${(teamCash / 1000).toFixed(1)}k</text>
							<text x={barX + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>{teamName}{isPlayer ? " ★" : ""}</text>
						{/each}
					</svg>
				</div>
				<div class="chart-card">
					<h4>Final Market Share</h4>
					<svg viewBox="0 0 400 200" class="bar-chart">
						<line x1="40" y1="175" x2="380" y2="175" stroke="var(--chart-baseline)" stroke-width="1" />
						{#each allTeamsSorted as teamName, teamIndex}
							{@const isPlayer = teamName === playerTeam}
							{@const aiIndex = aiCompetitors.findIndex(ai => ai.name === teamName)}
							{@const teamMarketShare = isPlayer ? marketShare : (history.length > 0 ? history[history.length - 1].teams[aiIndex + 1].marketShare : 0.25)}
							{@const barHeight = Math.max(2, teamMarketShare * 145)}
							{@const barX = 60 + teamIndex * 70}
							<rect x={barX} y={175 - barHeight} width="50" height={barHeight} fill={getTeamColor(teamName)} rx="4" />
							{#if isPlayer}
								<rect x={barX - 2} y={175 - barHeight - 2} width="54" height={barHeight + 4} fill="none" stroke="var(--chart-stroke-player)" stroke-width="2" rx="6" />
							{/if}
							<text x={barX + 25} y={175 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>{(teamMarketShare * 100).toFixed(0)}%</text>
							<text x={barX + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>{teamName}{isPlayer ? " ★" : ""}</text>
						{/each}
					</svg>
				</div>
				<div class="chart-card">
					<h4>Final Reputation</h4>
					<svg viewBox="0 0 400 200" class="bar-chart">
						<line x1="40" y1="175" x2="380" y2="175" stroke="var(--chart-baseline)" stroke-width="1" />
						{#each allTeamsSorted as teamName, teamIndex}
							{@const isPlayer = teamName === playerTeam}
							{@const aiIndex = aiCompetitors.findIndex(ai => ai.name === teamName)}
							{@const teamReputation = isPlayer ? reputation : aiCompetitors[aiIndex].reputation}
							{@const barHeight = Math.max(2, (teamReputation / 10) * 145)}
							{@const barX = 60 + teamIndex * 70}
							<rect x={barX} y={175 - barHeight} width="50" height={barHeight} fill={getTeamColor(teamName)} rx="4" />
							{#if isPlayer}
								<rect x={barX - 2} y={175 - barHeight - 2} width="54" height={barHeight + 4} fill="none" stroke="var(--chart-stroke-player)" stroke-width="2" rx="6" />
							{/if}
							<text x={barX + 25} y={175 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>{teamReputation.toFixed(1)}</text>
							<text x={barX + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10" font-weight={isPlayer ? "bold" : "normal"}>{teamName}{isPlayer ? " ★" : ""}</text>
						{/each}
					</svg>
				</div>
			</div>
		</div>
		<div class="gameover-actions">
			<ShareButton
				getText={getShareText}
				title="Apex Industries | onlinemath.games"
				gameId="apexindustries"
				variant="primary"
				label="Share Result"
				copiedLabel="Copied!"
				sharedLabel="Shared!"
			/>
			<button class="btn restart-btn" onclick={resetGame}>Play Again</button>
		</div>
	</div>
{:else if activeTab === "market"}
		<div class="tab-panel">
			<h2>📊 Projections</h2>
			<div class="research-content">
				<div class="research-card">
					<h3>Your Quality</h3>
					<p>Your current quality score: <strong>{quality.toFixed(2)}</strong></p>
					<p class="research-note">Compare this with customer segment preferences below.</p>
				</div>
				<div class="research-card">
					<h3>Market Demand</h3>
					<p>Current market demand: <strong>{marketDemand} units</strong></p>
					<p class="research-note">Market grows -1% to +9% per quarter.</p>
				</div>
				<div class="research-card">
					<h3>Price Sensitivity</h3>
					<p>Current sensitivity: <strong>{priceSensitivity.toFixed(2)}×</strong> {priceSensitivity > 1.2 ? "(customers very picky)" : priceSensitivity < 0.8 ? "(customers tolerant)" : "(normal)"}</p>
					<p class="research-note">Sensitivity drifts each quarter — sometimes shoppers care a lot about price, sometimes barely.</p>
				</div>
				<div class="research-card">
					<h3>Customer Segments</h3>
					<p>Different customers want different things. Match your quality to a segment's preference and stay near their willingness-to-pay.</p>
					<table class="segment-table">
						<thead>
							<tr><th>Segment</th><th>Quality</th><th>WTP</th><th>Share</th></tr>
						</thead>
						<tbody>
							{#each segments as seg}
								<tr>
									<td>{seg.name}</td>
									<td>{seg.qualityPreference.toFixed(1)}</td>
									<td>${seg.willingnessToPay}</td>
									<td>{(seg.weight * 100).toFixed(0)}%</td>
								</tr>
							{/each}
						</tbody>
					</table>
					<p class="research-note">Segment shares shift quarter to quarter.</p>
				</div>
				<div class="research-card">
					<h3>Marketing Effectiveness</h3>
					<p>Marketing has strong initial impact but saturates quickly.</p>
					<p class="research-note">Consistent marketing maintains brand awareness.</p>
				</div>
			</div>
		</div>

	{:else if activeTab === "results"}
		<div class="tab-panel">
			<h2>📈 Results</h2>
			{#if history.length === 0}
				<p class="no-data">No quarterly data available yet. Complete a quarter to see results.</p>
			{:else}
				<div class="chart-container">
					{#if activeChart === "quality"}
						<div class="chart-card">
							<h3>Quality Comparison (Current Quarter)</h3>
							<div class="chart">
								<svg viewBox="0 0 400 200" class="line-chart">
									<!-- Grid lines -->
									{#each [1, 3, 5, 7, 9] as y}
										<line x1="40" y1={200 - (y / 9) * 160} x2="380" y2={200 - (y / 9) * 160} stroke="var(--chart-grid-line)" stroke-width="1" />
										<text x="30" y={200 - (y / 9) * 160 + 4} text-anchor="end" fill="var(--chart-text-muted)" font-size="10">{y}</text>
									{/each}
									{#each history[history.length - 1].teams as team, teamIndex}
										{@const barHeight = Math.max(2, (team.quality / 9) * 155)}
										{@const barX = 60 + teamIndex * 70}
										<rect x={barX} y={178 - barHeight} width="50" height={barHeight} fill={getTeamColor(team.name)} rx="4" />
										<text x={barX + 25} y={178 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="11" font-weight="bold">{team.quality.toFixed(1)}</text>
									{/each}
									<!-- X-axis labels -->
									{#each history[history.length - 1].teams as team, teamIndex}
										<text x={60 + teamIndex * 70 + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10">{team.name}</text>
									{/each}
								</svg>
							</div>
						</div>
					{:else if activeChart === "price"}
						<div class="chart-card">
							<h3>Price Comparison (Current Quarter)</h3>
							<div class="chart">
								<svg viewBox="0 0 400 200" class="line-chart">
									<!-- Grid lines -->
									{#each [5, 10, 15, 20, 25, 30] as y}
										<line x1="40" y1={178 - ((y - 5) / 25) * 155} x2="380" y2={178 - ((y - 5) / 25) * 155} stroke="var(--chart-grid-line)" stroke-width="1" />
										<text x="30" y={178 - ((y - 5) / 25) * 155 + 4} text-anchor="end" fill="var(--chart-text-muted)" font-size="10">${y}</text>
									{/each}
									{#each history[history.length - 1].teams as team, teamIndex}
										{@const barHeight = Math.max(2, ((team.price - 5) / 25) * 155)}
										{@const barX = 60 + teamIndex * 70}
										<rect x={barX} y={178 - barHeight} width="50" height={barHeight} fill={getTeamColor(team.name)} rx="4" />
										<text x={barX + 25} y={178 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="11" font-weight="bold">${team.price.toFixed(0)}</text>
									{/each}
									<!-- X-axis labels -->
									{#each history[history.length - 1].teams as team, teamIndex}
										<text x={60 + teamIndex * 70 + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10">{team.name}</text>
									{/each}
								</svg>
							</div>
						</div>
					{:else if activeChart === "market"}
						<div class="chart-card">
							<h3>Market Share (Current Quarter)</h3>
							<div class="chart">
								<svg viewBox="0 0 400 200" class="line-chart">
									<!-- Grid lines -->
									{#each [0, 0.2, 0.4, 0.6, 0.8, 1.0] as y}
										<line x1="40" y1={178 - y * 155} x2="380" y2={178 - y * 155} stroke="var(--chart-grid-line)" stroke-width="1" />
										<text x="30" y={178 - y * 155 + 4} text-anchor="end" fill="var(--chart-text-muted)" font-size="10">{(y * 100).toFixed(0)}%</text>
									{/each}
									{#each history[history.length - 1].teams as team, teamIndex}
										{@const barHeight = Math.max(2, team.marketShare * 155)}
										{@const barX = 60 + teamIndex * 70}
										<rect x={barX} y={178 - barHeight} width="50" height={barHeight} fill={getTeamColor(team.name)} rx="4" />
										<text x={barX + 25} y={178 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="11" font-weight="bold">{(team.marketShare * 100).toFixed(0)}%</text>
									{/each}
									<!-- X-axis labels -->
									{#each history[history.length - 1].teams as team, teamIndex}
										<text x={60 + teamIndex * 70 + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10">{team.name}</text>
									{/each}
								</svg>
							</div>
						</div>
					{:else if activeChart === "pay"}
						<div class="chart-card">
							<h3>Employee Pay (Current Quarter)</h3>
							<div class="chart">
								<svg viewBox="0 0 400 200" class="line-chart">
									<!-- Grid lines -->
									{#each [50, 80, 110, 140, 170, 200] as y}
										<line x1="40" y1={178 - ((y - 50) / 150) * 155} x2="380" y2={178 - ((y - 50) / 150) * 155} stroke="var(--chart-grid-line)" stroke-width="1" />
										<text x="30" y={178 - ((y - 50) / 150) * 155 + 4} text-anchor="end" fill="var(--chart-text-muted)" font-size="10">${y}</text>
									{/each}
									{#each history[history.length - 1].teams as team, teamIndex}
										{@const teamPay = team.employeePay}
										{@const barHeight = Math.max(2, ((teamPay - 50) / 150) * 155)}
										{@const barX = 60 + teamIndex * 70}
										<rect x={barX} y={178 - barHeight} width="50" height={barHeight} fill={getTeamColor(team.name)} rx="4" />
										<text x={barX + 25} y={178 - barHeight - 6} text-anchor="middle" fill="var(--chart-text)" font-size="11" font-weight="bold">${teamPay.toFixed(0)}</text>
									{/each}
									<!-- X-axis labels -->
									{#each history[history.length - 1].teams as team, teamIndex}
										<text x={60 + teamIndex * 70 + 25} y="195" text-anchor="middle" fill="var(--chart-text-muted)" font-size="10">{team.name}</text>
									{/each}
								</svg>
							</div>
						</div>
					{/if}

					<div class="chart-buttons">
						<button class="chart-btn" class:active={activeChart === "quality"} onclick={() => activeChart = "quality"}>Quality</button>
						<button class="chart-btn" class:active={activeChart === "price"} onclick={() => activeChart = "price"}>Price</button>
						<button class="chart-btn" class:active={activeChart === "market"} onclick={() => activeChart = "market"}>Market Share</button>
						<button class="chart-btn" class:active={activeChart === "pay"} onclick={() => activeChart = "pay"}>Pay</button>
					</div>
				</div>

				<div class="results-history">
					{#each history as entry}
						<div class="history-card">
							<div class="history-header">Quarter {entry.turn}</div>
							<div class="history-stats">
								<div class="history-stat">
									<span class="label">Market Share</span>
									<span class="value">{formatPercent(entry.marketShare)}</span>
								</div>
								<div class="history-stat">
									<span class="label">Cash</span>
									<span class="value">${formatMoney(entry.cash)}</span>
								</div>
								<div class="history-stat">
									<span class="label">Profit</span>
									<span class="value" class:positive={entry.profit >= 0} class:negative={entry.profit < 0}>
										${formatMoney(entry.profit)}
									</span>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>

	{:else if activeTab === "competitor"}
		<div class="tab-panel">
			<h2>🔍 Competitors</h2>
			<div class="competitor-insights">
				<div class="insight-card">
					<h3>Team: {playerTeam}</h3>
					<p>You are competing against 3 AI teams: {aiCompetitors.map(ai => ai.name).join(", ")}</p>
				</div>
				<div class="insight-card">
					<h3>AI Team Details</h3>
					{#each aiCompetitors as ai}
						{@const aiIndex = aiCompetitors.findIndex(comp => comp.name === ai.name)}
						{@const aiMarketShare = history.length > 0 ? history[history.length - 1].teams[aiIndex + 1].marketShare : 0.25}
						<div class="ai-team-detail">
							<strong>{ai.name}</strong>
							<table class="insight-table">
								<tbody>
									<tr>
										<td>Price</td>
										<td>${ai.price.toFixed(2)}</td>
										<td class:positive={price < ai.price} class:negative={price > ai.price}>
											{price < ai.price ? "Lower ✓" : price > ai.price ? "Higher ✗" : "Equal"}
										</td>
									</tr>
									<tr>
										<td>Quality</td>
										<td>{ai.quality.toFixed(2)}</td>
										<td class:positive={quality > ai.quality} class:negative={quality < ai.quality}>
											{quality > ai.quality ? "Higher ✓" : quality < ai.quality ? "Lower ✗" : "Equal"}
										</td>
									</tr>
									<tr>
										<td>Marketing</td>
										<td>${ai.marketing}</td>
										<td class:positive={marketing > ai.marketing} class:negative={marketing < ai.marketing}>
											{marketing > ai.marketing ? "Higher ✓" : marketing < ai.marketing ? "Lower ✗" : "Equal"}
										</td>
									</tr>
									<tr>
										<td>Reputation</td>
										<td>{ai.reputation.toFixed(2)}</td>
										<td class:positive={reputation > ai.reputation} class:negative={reputation < ai.reputation}>
											{reputation > ai.reputation ? "Higher ✓" : reputation < ai.reputation ? "Lower ✗" : "Equal"}
										</td>
									</tr>
									<tr>
										<td>Market Share</td>
										<td>{formatPercent(aiMarketShare)}</td>
										<td class:positive={marketShare > aiMarketShare} class:negative={marketShare < aiMarketShare}>
											{marketShare > aiMarketShare ? "Higher ✓" : marketShare < aiMarketShare ? "Lower ✗" : "Equal"}
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					{/each}
				</div>
				<div class="insight-card">
					<h3>Competitor Behavior</h3>
					<p>AI teams adjust strategies each quarter using base values +/- one option in each direction.</p>
					<p class="insight-note">Monitor their moves and adapt your strategy accordingly.</p>
				</div>
				<div class="insight-card">
					<h3>Market Position</h3>
					<div class="position-indicator">
						<div class="position-bar" style="width: {marketShare * 100}%"></div>
						<span class="position-label">Your Share: {formatPercent(marketShare)}</span>
					</div>
					<p class="insight-note">
						{#if marketShare > 0.6}
							Dominating the market
						{:else if marketShare < 0.2}
							Struggling to gain traction
						{:else}
							Competitive position
						{/if}
					</p>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.apex-container {
		width: 100%;
		height: 100%;
		max-height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		color: var(--game-text-primary);
		font-family: "Outfit", "Inter", sans-serif;
		background: var(--apex-bg);
		padding: 2rem;
		position: relative;
		overflow-y: auto;

		/* Default Dark Theme variables */
		--apex-bg: #09090b;
		--apex-panel-bg: #18181b;
		--apex-panel-border: rgba(255, 255, 255, 0.1);
		--apex-panel-shadow: rgba(0, 0, 0, 0.5);
		--apex-card-bg: rgba(255, 255, 255, 0.03);
		--apex-card-border: rgba(255, 255, 255, 0.05);
		--apex-tab-btn-bg: rgba(255, 255, 255, 0.05);
		--apex-tab-btn-border: rgba(255, 255, 255, 0.1);
		--apex-tab-btn-hover-bg: rgba(255, 255, 255, 0.1);
		--apex-input-bg: #27272a;
		--apex-input-border: #3f3f46;
		--apex-input-hover-bg: #3f3f46;
		--apex-input-hover-border: #52525b;

		/* Chart variable overrides */
		--chart-text: white;
		--chart-text-muted: rgba(255, 255, 255, 0.7);
		--chart-grid-line: rgba(255, 255, 255, 0.1);
		--chart-baseline: rgba(255, 255, 255, 0.3);
		--chart-stroke-player: white;
	}

	:global(html[data-theme='light']) .apex-container {
		--apex-bg: #f7f1e6;
		--apex-panel-bg: rgba(255, 250, 241, 0.95);
		--apex-panel-border: rgba(106, 84, 58, 0.24);
		--apex-panel-shadow: rgba(106, 84, 58, 0.18);
		--apex-card-bg: rgba(255, 255, 255, 0.4);
		--apex-card-border: rgba(106, 84, 58, 0.15);
		--apex-tab-btn-bg: rgba(106, 84, 58, 0.06);
		--apex-tab-btn-border: rgba(106, 84, 58, 0.18);
		--apex-tab-btn-hover-bg: rgba(106, 84, 58, 0.12);
		--apex-input-bg: rgba(255, 255, 255, 0.85);
		--apex-input-border: rgba(106, 84, 58, 0.35);
		--apex-input-hover-bg: rgba(255, 255, 255, 0.95);
		--apex-input-hover-border: rgba(106, 84, 58, 0.55);

		/* Chart variable overrides */
		--chart-text: #2f251c;
		--chart-text-muted: rgba(47, 37, 28, 0.65);
		--chart-grid-line: rgba(106, 84, 58, 0.15);
		--chart-baseline: rgba(106, 84, 58, 0.4);
		--chart-stroke-player: #2f251c;
	}

	.header {
		text-align: center;
		margin-bottom: 2rem;
	}

	.turn-badge {
		background: #3b82f6;
		color: #ffffff;
		font-weight: 900;
		font-size: 0.7rem;
		padding: 0.2rem 0.8rem;
		border-radius: 4px;
		display: inline-block;
		margin-bottom: 0.5rem;
	}

	h1 {
		font-size: 2.5rem;
		font-weight: 900;
		margin: 0;
		letter-spacing: -2px;
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
	}

	.team-dot {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		display: inline-block;
		flex-shrink: 0;
	}

	.tab-nav {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 1.5rem;
		flex-wrap: wrap;
		justify-content: center;
	}

	.tab-btn {
		background: var(--apex-tab-btn-bg);
		border: 1px solid var(--apex-tab-btn-border);
		color: var(--game-text-muted);
		padding: 0.6rem 1rem;
		border-radius: 8px;
		font-weight: 600;
		font-size: 0.8rem;
		cursor: pointer;
		transition: all 0.2s;
		white-space: nowrap;
	}

	.tab-btn:hover {
		background: var(--apex-tab-btn-hover-bg);
		color: var(--game-text-primary);
	}

	.tab-btn.active {
		background: #3b82f6;
		border-color: #3b82f6;
		color: #ffffff;
	}

	@media (max-width: 1024px) {
		.tab-btn {
			font-size: 0.7rem;
			padding: 0.5rem 0.8rem;
		}
	}

	.tab-panel {
		background: var(--apex-panel-bg);
		padding: 2rem;
		border-radius: 1rem;
		border: 1px solid var(--apex-panel-border);
		box-shadow: 0 20px 50px var(--apex-panel-shadow);
		min-width: 400px;
		max-width: 600px;
		width: 100%;
	}

	.tab-panel h2 {
		font-size: 1.5rem;
		font-weight: 900;
		margin: 0 0 1.5rem;
	}

	.research-content,
	.competitor-insights,
	.results-history {
		display: grid;
		gap: 1rem;
	}

	.research-card,
	.insight-card,
	.history-card {
		background: var(--apex-card-bg);
		padding: 1rem;
		border-radius: 8px;
		border: 1px solid var(--apex-card-border);
	}

	.research-card h3,
	.insight-card h3,
	.history-header {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--game-text-primary);
		margin: 0 0 0.5rem;
	}

	.quality-label {
		font-size: 0.75rem;
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.quality-value {
		font-size: 0.9rem;
		font-weight: 800;
		color: #3b82f6;
	}

	.inventory-preview {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 0.4rem;
		padding: 0.4rem 0.6rem;
		background: rgba(16, 185, 129, 0.1);
		border-radius: 6px;
		border: 1px solid rgba(16, 185, 129, 0.2);
	}

	.inventory-label {
		font-size: 0.75rem;
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.inventory-value {
		font-size: 0.9rem;
		font-weight: 800;
		color: #10b981;
	}

	.dump-btn {
		margin-top: 0.5rem;
		padding: 0.4rem 0.8rem;
		font-size: 0.75rem;
		background: rgba(239, 68, 68, 0.1);
		color: var(--game-text-muted);
		border: 1px solid rgba(239, 68, 68, 0.3);
		border-radius: 6px;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.dump-btn:hover {
		background: rgba(239, 68, 68, 0.2);
		border-color: rgba(239, 68, 68, 0.5);
		color: var(--game-text-primary);
	}

	.input-preview {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 0.4rem;
		padding: 0.4rem 0.6rem;
		background: var(--apex-tab-btn-bg);
		border-radius: 6px;
		border: 1px solid var(--apex-tab-btn-border);
	}

	.preview-label {
		font-size: 0.75rem;
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.preview-value {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--game-text-primary);
	}

	.efficiency-preview {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 0.4rem;
		padding: 0.4rem 0.6rem;
		background: rgba(245, 158, 11, 0.1);
		border-radius: 6px;
		border: 1px solid rgba(245, 158, 11, 0.2);
	}

	.efficiency-label {
		font-size: 0.75rem;
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.efficiency-value {
		font-size: 0.85rem;
		font-weight: 700;
		color: #f59e0b;
	}

	.projections-panel {
		margin-bottom: 2rem;
		padding: 1rem;
		background: var(--apex-card-bg);
		border-radius: 8px;
		border: 1px solid var(--apex-card-border);
	}

	.projections-panel h3 {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--game-text-primary);
		margin: 0 0 1rem;
	}

	.projection-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.75rem;
	}

	.projection-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.5rem 0.75rem;
		background: var(--apex-card-bg);
		border-radius: 6px;
	}

	.projection-item.total {
		grid-column: span 2;
		background: rgba(239, 68, 68, 0.1);
		border: 1px solid rgba(239, 68, 68, 0.2);
	}

	.projection-item.breakeven {
		grid-column: span 2;
		background: rgba(16, 185, 129, 0.1);
		border: 1px solid rgba(16, 185, 129, 0.2);
	}

	.projection-label {
		font-size: 0.8rem;
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.projection-value {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--game-text-primary);
	}

	.final-charts {
		margin-top: 2rem;
	}

	.final-charts h3 {
		font-size: 1rem;
		font-weight: 700;
		color: var(--game-text-primary);
		margin: 0 0 1rem;
	}

	.chart-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 1rem;
	}

	.chart-grid .chart-card {
		padding: 1rem;
		background: var(--apex-card-bg);
		border-radius: 8px;
		border: 1px solid var(--apex-card-border);
	}

	.chart-grid h4 {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--game-text-muted);
		margin: 0 0 0.75rem;
	}

	.bar-chart {
		width: 100%;
		height: auto;
	}

	.segment-table {
		width: 100%;
		border-collapse: collapse;
		margin: 0.5rem 0;
		font-size: 0.8rem;
	}

	.segment-table th,
	.segment-table td {
		text-align: left;
		padding: 0.25rem 0.5rem;
		border-bottom: 1px solid var(--apex-card-border);
	}

	.segment-table th {
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.segment-table td {
		color: var(--game-text-muted);
	}

	.research-card p,
	.insight-card p {
		font-size: 0.85rem;
		color: var(--game-text-muted);
		margin: 0 0 0.5rem;
		line-height: 1.5;
	}

	.research-note,
	.insight-note {
		font-size: 0.75rem;
		color: var(--game-text-soft);
		font-style: italic;
		margin: 0;
	}

	.history-stats {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin-top: 0.5rem;
	}

	.history-stat {
		text-align: center;
	}

	.history-stat .label {
		font-size: 0.7rem;
		color: var(--game-text-soft);
		font-weight: 700;
		text-transform: uppercase;
		display: block;
		margin-bottom: 0.2rem;
	}

	.history-stat .value {
		font-size: 0.9rem;
		font-weight: 900;
	}

	.no-data {
		text-align: center;
		color: var(--game-text-soft);
		font-size: 0.9rem;
		padding: 2rem;
	}

	.insight-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}

	.insight-table td {
		padding: 0.5rem;
		color: var(--game-text-muted);
		font-weight: 600;
		border-bottom: 1px solid var(--apex-card-border);
	}

	.insight-table tr:last-child td {
		border-bottom: none;
	}

	.position-indicator {
		background: var(--apex-tab-btn-bg);
		border-radius: 8px;
		padding: 0.5rem;
		margin-bottom: 0.5rem;
	}

	.position-bar {
		height: 8px;
		background: var(--color-indigo);
		border-radius: 4px;
		margin-bottom: 0.5rem;
		transition: width 0.3s ease;
	}

	.position-label {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--game-text-primary);
	}

	.ai-team-detail {
		padding: 0.5rem;
		margin-bottom: 0.5rem;
		background: var(--apex-card-bg);
		border: 1px solid var(--apex-card-border);
		border-radius: 6px;
	}

	.ai-team-detail:last-child {
		margin-bottom: 0;
	}

	.ai-team-detail strong {
		display: block;
		margin-bottom: 0.3rem;
		font-size: 0.85rem;
		color: var(--game-text-primary);
	}

	.chart-container {
		margin-bottom: 2rem;
	}

	.chart-buttons {
		display: flex;
		gap: 0.5rem;
		justify-content: center;
		margin-top: 1rem;
	}

	.chart-btn {
		padding: 0.5rem 1rem;
		font-size: 0.85rem;
		background: var(--apex-tab-btn-bg);
		color: var(--game-text-muted);
		border: 1px solid var(--apex-tab-btn-border);
		border-radius: 6px;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.chart-btn:hover {
		background: var(--apex-tab-btn-hover-bg);
		color: var(--game-text-primary);
	}

	.chart-btn.active {
		background: #3b82f6;
		border-color: #3b82f6;
		color: #ffffff;
	}

	.chart-card {
		background: var(--apex-card-bg);
		padding: 1rem;
		border-radius: 8px;
		border: 1px solid var(--apex-card-border);
	}

	.chart-card h3 {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--game-text-primary);
		margin: 0 0 1rem;
	}

	.chart {
		position: relative;
	}

	.line-chart {
		width: 100%;
		height: auto;
	}

	.game-viewport {
		background: var(--apex-panel-bg);
		padding: 2rem;
		border-radius: 1rem;
		border: 1px solid var(--apex-panel-border);
		box-shadow: 0 20px 50px var(--apex-panel-shadow);
		min-width: 500px;
		max-width: 600px;
		width: 100%;
		overflow: visible;
	}

	.stats-panel {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
		gap: 0.75rem;
		margin-bottom: 2rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--apex-panel-border);
	}

	.stat {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		background: var(--apex-card-bg);
		padding: 0.75rem 0.5rem;
		border-radius: 8px;
		border: 1px solid var(--apex-card-border);
	}

	.stat .label {
		font-size: 0.7rem;
		color: var(--game-text-soft);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		margin-bottom: 0.3rem;
	}

	.stat .value {
		font-size: 1.1rem;
		font-weight: 900;
	}

	@media (max-width: 1024px) {
		.stat .value {
			font-size: 0.9rem;
		}
	}

	.inputs-panel {
		margin-bottom: 2rem;
	}

	.inputs-panel h3 {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--game-text-muted);
		margin: 0 0 1rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.input-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 1rem;
	}

	.input-group {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.input-group-wide {
		grid-column: span 2;
	}

	.input-label-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}

	.input-current {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--game-text-primary);
	}

	.slider {
		width: 100%;
		accent-color: #3b82f6;
		cursor: pointer;
	}

	.input-group label {
		font-size: 0.8rem;
		color: var(--game-text-soft);
		font-weight: 600;
	}

	.input-group select,
	.input-group input[type="number"] {
		background: var(--apex-input-bg);
		border: 1px solid var(--apex-input-border);
		color: var(--game-text-primary);
		padding: 0.6rem 0.8rem;
		border-radius: 8px;
		font-weight: 700;
		font-size: 0.9rem;
		cursor: pointer;
		transition: all 0.2s;
	}

	.input-group select:hover,
	.input-group input[type="number"]:hover {
		background: var(--apex-input-hover-bg);
		border-color: var(--apex-input-hover-border);
	}

	.input-group select:focus,
	.input-group input[type="number"]:focus {
		outline: none;
		border-color: #3b82f6;
	}

	.competitor-panel {
		margin-bottom: 2rem;
		padding: 1rem;
		background: var(--apex-card-bg);
		border: 1px solid var(--apex-card-border);
		border-radius: 8px;
	}

	.competitor-panel h3 {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--game-text-soft);
		margin: 0 0 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.competitor-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}

	.competitor-table td {
		padding: 0.5rem;
		color: var(--game-text-muted);
		font-weight: 600;
		border-bottom: 1px solid var(--apex-card-border);
	}

	.competitor-table tr:last-child td {
		border-bottom: none;
	}

	.btn {
		width: 100%;
		padding: 1rem;
		border: none;
		border-radius: 12px;
		font-weight: 800;
		font-size: 1rem;
		cursor: pointer;
		transition: all 0.2s;
	}

	.btn:not(:disabled):hover {
		transform: scale(1.02);
	}

	.execute-btn {
		background: #3b82f6;
		color: #ffffff;
	}

	.execute-btn:hover {
		background: #2563eb;
	}

	.results-panel, .game-over-panel {
		background: var(--apex-panel-bg);
		padding: 2rem;
		border-radius: 1rem;
		border: 1px solid var(--apex-panel-border);
		box-shadow: 0 20px 50px var(--apex-panel-shadow);
		min-width: 400px;
		max-width: 500px;
		width: 100%;
		text-align: center;
		overflow: visible;
	}

	.results-panel h2, .game-over-panel h2 {
		font-size: 1.75rem;
		font-weight: 900;
		margin: 0 0 1rem;
	}

	.feedback-message {
		background: var(--apex-card-bg);
		border: 1px solid var(--apex-card-border);
		padding: 1rem;
		border-radius: 8px;
		margin-bottom: 1.5rem;
		font-size: 0.9rem;
		color: var(--game-text-muted);
		font-weight: 600;
	}

	.results-stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
		margin-bottom: 1.5rem;
	}

	.result {
		background: var(--apex-card-bg);
		border: 1px solid var(--apex-card-border);
		padding: 1rem;
		border-radius: 8px;
	}

	.result .label {
		font-size: 0.75rem;
		color: var(--game-text-soft);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		display: block;
		margin-bottom: 0.25rem;
	}

	.result .value {
		font-size: 1.25rem;
		font-weight: 900;
	}

	.positive {
		color: #10b981;
	}

	.negative {
		color: #ef4444;
	}

	.market-share-arrow {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		margin-bottom: 1.5rem;
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--game-text-muted);
	}

	.arrow.up {
		color: #10b981;
		font-size: 1.5rem;
	}

	.arrow.down {
		color: #ef4444;
		font-size: 1.5rem;
	}

	.next-btn, .restart-btn {
		background: #10b981;
		color: #ffffff;
	}

	.next-btn:hover, .restart-btn:hover {
		background: #059669;
		transform: scale(1.02);
	}

	.final-stats {
		display: flex;
		justify-content: center;
		gap: 2rem;
		margin-bottom: 2rem;
		flex-wrap: wrap;
	}

	.final-stat {
		text-align: center;
	}

	.final-stat .label {
		font-size: 0.8rem;
		color: var(--game-text-soft);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		display: block;
		margin-bottom: 0.5rem;
	}

	.final-stat .value {
		font-size: 2rem;
		font-weight: 900;
	}

	.history {
		margin-top: 2rem;
		text-align: left;
	}

	.history h3 {
		font-size: 1rem;
		font-weight: 700;
		margin: 0 0 1rem;
		color: var(--game-text-muted);
	}

	.history-list {
		max-height: none;
		overflow: visible;
		background: var(--apex-card-bg);
		border: 1px solid var(--apex-card-border);
		border-radius: 8px;
		padding: 0.5rem;
	}

	.history-entry {
		display: grid;
		grid-template-columns: 1fr 1fr 1fr;
		gap: 0.5rem;
		padding: 0.5rem;
		border-bottom: 1px solid var(--apex-card-border);
		font-size: 0.85rem;
	}

	.history-entry:last-child {
		border-bottom: none;
	}

	@media (max-width: 1024px) {
		.apex-container {
			padding: 0.75rem;
			align-items: stretch;
			justify-content: flex-start;
			overflow: visible;
		}

		.header {
			margin-bottom: 0.75rem;
		}

		h1 {
			font-size: clamp(1.35rem, 5.8vw, 1.7rem);
			letter-spacing: -0.04em;
		}

		.game-viewport,
		.results-panel,
		.game-over-panel,
		.tab-panel {
			min-width: 0;
			max-width: 100%;
			width: 100%;
			padding: 0.85rem;
			border-radius: 0.75rem;
			box-sizing: border-box;
			max-height: none;
			overflow: visible;
		}

		.stats-panel,
		.results-stats,
		.input-grid {
			gap: 0.6rem;
		}

		.competitor-table {
			table-layout: fixed;
			word-break: break-word;
		}

		.competitor-table td {
			padding: 0.4rem;
			font-size: 0.78rem;
		}

		.final-stat .value {
			font-size: 1.4rem;
		}
	}

	@media (max-width: 640px) {
		.input-grid,
		.chart-grid {
			grid-template-columns: 1fr;
		}

		.input-group-wide {
			grid-column: span 1;
		}
	}

	.gameover-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		justify-content: center;
		align-items: center;
		margin-top: 1rem;
	}
</style>
