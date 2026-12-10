let currency = 'UZS';
let selectedMonths = 3;
let baseRate = 17.0;
let growthChart = null;
let termsChart = null;

const amountInput = document.getElementById('amountInput');
const amountRange = document.getElementById('amountRange');
const capToggle = document.getElementById('capToggle');
const topupToggle = document.getElementById('topupToggle');
const withdrawToggle = document.getElementById('withdrawToggle');
const monthlyTopupBox = document.getElementById('monthlyTopupBox');
const monthlyAddInput = document.getElementById('monthlyAddInput');
const aiGoalSelect = document.getElementById('aiGoalSelect');

// TBC Official Rate Schedules
const tbcRates = {
    UZS: [
        { months: 3, rate: 17.0 },
        { months: 6, rate: 17.0 },
        { months: 13, rate: 16.0 },
        { months: 24, rate: 15.0 }
    ],
    USD: [
        { months: 13, rate: 5.0 },
        { months: 18, rate: 5.5 },
        { months: 24, rate: 6.0 }
    ]
};

function renderDurationPills() {
    const container = document.getElementById('durationPills');
    const list = tbcRates[currency];
    container.innerHTML = list.map((item, idx) => `
        <button type="button" class="dur-btn ${idx === 0 ? 'active' : ''}" data-months="${item.months}" data-rate="${item.rate}">
            <span class="m-txt">${item.months} oy</span>
            <span class="r-txt">${item.rate.toFixed(1).replace('.', ',')}%</span>
        </button>
    `).join('');

    selectedMonths = list[0].months;
    baseRate = list[0].rate;

    container.querySelectorAll('.dur-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            container.querySelectorAll('.dur-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedMonths = Number(btn.dataset.months);
            baseRate = Number(btn.dataset.rate);
            recalculateTBC();
        });
    });
}

// Currency Switch (UZS / USD)
document.querySelectorAll('.curr-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.curr-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currency = btn.dataset.curr;

        if (currency === 'USD') {
            document.getElementById('unitTag').innerText = 'USD';
            document.getElementById('maxLimitHint').innerText = 'Min: $1 000 | Maks: $50 000';
            amountInput.min = 1000; amountInput.max = 50000; amountInput.step = 100; amountInput.value = 5000;
            amountRange.min = 1000; amountRange.max = 50000; amountRange.step = 500; amountRange.value = 5000;
            monthlyAddInput.value = 200;
            topupToggle.checked = true;
            monthlyTopupBox.style.display = 'block';
            withdrawToggle.checked = false;
            withdrawToggle.disabled = true;
        } else {
            document.getElementById('unitTag').innerText = 'UZS';
            document.getElementById('maxLimitHint').innerText = "Min: 100 000 | Maks: 5 000 000 000 so'm";
            amountInput.min = 100000; amountInput.max = 5000000000; amountInput.step = 100000; amountInput.value = 50000000;
            amountRange.min = 100000; amountRange.max = 500000000; amountRange.step = 500000; amountRange.value = 50000000;
            monthlyAddInput.value = 1000000;
            withdrawToggle.disabled = false;
        }
        renderDurationPills();
        recalculateTBC();
    });
});

// Sync slider and input
amountRange.addEventListener('input', () => { amountInput.value = amountRange.value; recalculateTBC(); });
amountInput.addEventListener('input', () => { amountRange.value = Math.min(amountRange.max, amountInput.value); recalculateTBC(); });
monthlyAddInput.addEventListener('input', recalculateTBC);

capToggle.addEventListener('change', recalculateTBC);
topupToggle.addEventListener('change', () => {
    monthlyTopupBox.style.display = topupToggle.checked ? 'block' : 'none';
    if (!topupToggle.checked && withdrawToggle.checked) {
        withdrawToggle.checked = false;
    }
    recalculateTBC();
});
withdrawToggle.addEventListener('change', () => {
    if (withdrawToggle.checked) {
        topupToggle.checked = true;
        monthlyTopupBox.style.display = 'block';
    }
    recalculateTBC();
});
aiGoalSelect.addEventListener('change', recalculateTBC);

function formatCurr(val) {
    const num = Math.round(val);
    if (currency === 'USD') {
        return '$' + num.toLocaleString('en-US');
    }
    return num.toLocaleString('uz-UZ') + ' UZS';
}

function recalculateTBC() {
    const principal = Math.max(currency === 'USD' ? 1000 : 100000, Number(amountInput.value) || 0);
    const hasCap = capToggle.checked;
    const hasTopup = topupToggle.checked;
    const hasWithdraw = withdrawToggle.checked && currency === 'UZS';
    const monthlyAdd = hasTopup ? Math.max(0, Number(monthlyAddInput.value) || 0) : 0;

    // TBC Bank real rate adjustment logic
    let effectiveRate = baseRate;
    if (hasCap) effectiveRate += 0.2;
    if (hasTopup && !hasWithdraw) effectiveRate -= 0.5;
    if (hasWithdraw) effectiveRate -= 1.2;

    // Determine TBC product type & max limit
    let productType = "To'ldirilmaydigan va yechilmaydigan";
    let maxAllowed = currency === 'USD' ? 50000 : 5000000000;
    if (hasTopup && hasWithdraw) {
        productType = "To'ldiriladigan va qisman yechiladigan";
        maxAllowed = 1000000000;
    } else if (hasTopup) {
        productType = "To'ldiriladigan (yechishsiz)";
        maxAllowed = currency === 'USD' ? 50000 : 2000000000;
    }

    document.getElementById('maxLimitHint').innerText = currency === 'USD'
        ? 'Maksimal limit: $50 000'
        : `Maksimal limit: ${(maxAllowed / 1000000000)} mlrd so'm`;

    const monthlyRate = (effectiveRate / 100) / 12;
    let balance = principal;
    let totalInvested = principal;
    let totalProfit = 0;

    const labels = [];
    const balSeries = [];
    const invSeries = [];
    const scheduleHtml = [];

    for (let m = 1; m <= selectedMonths; m++) {
        const startBal = balance;
        const add = m === 1 ? 0 : monthlyAdd;
        const baseForMonth = startBal + add;
        totalInvested += add;

        const profitMonth = baseForMonth * monthlyRate;
        totalProfit += profitMonth;

        if (hasCap) {
            balance = baseForMonth + profitMonth;
        } else {
            balance = baseForMonth;
        }

        const displayEndBal = hasCap ? balance : (balance + totalProfit);

        labels.push(m + '-oy');
        balSeries.push(Math.round(displayEndBal));
        invSeries.push(Math.round(totalInvested));

        scheduleHtml.push(`
            <tr>
                <td><strong>${m}-oy</strong></td>
                <td>${formatCurr(startBal)}</td>
                <td>${formatCurr(add)}</td>
                <td class="text-green">+${formatCurr(profitMonth)}</td>
                <td>${formatCurr(totalProfit)}</td>
                <td><strong>${formatCurr(displayEndBal)}</strong></td>
            </tr>
        `);
    }

    const finalSum = totalInvested + totalProfit;

    // Update Hero Banner
    document.getElementById('heroTotalSum').innerText = formatCurr(finalSum);
    document.getElementById('heroAppliedRate').innerText = effectiveRate.toFixed(1).replace('.', ',') + '% yiliga';
    document.getElementById('heroProductType').innerText = productType;
    document.getElementById('heroPrincipal').innerText = formatCurr(totalInvested);
    document.getElementById('heroProfit').innerText = '+' + formatCurr(totalProfit);

    // Update Schedule Table
    document.getElementById('scheduleBody').innerHTML = scheduleHtml.join('');

    // AI Financial Advisor Logic
    const goal = aiGoalSelect.value;
    let aiScore = 82;
    if (hasCap) aiScore += 7;
    if (selectedMonths <= 6 && currency === 'UZS') aiScore += 6;
    if (hasTopup) aiScore += 4;
    aiScore = Math.min(99, aiScore);
    document.getElementById('aiScoreBadge').innerText = `AI Optimal Ball: ${aiScore}/100`;

    const aiNotes = [
        `<strong>TBC Stavka Tahlili:</strong> Hozirgi <strong>${selectedMonths} oylik</strong> muddat va tanlangan opsiyalar bilan yillik stavkangiz <strong>${effectiveRate.toFixed(1).replace('.', ',')}%</strong> ni tashkil etmoqda. ${hasCap ? "Avtomatik kapitalizatsiya (+0,2%) yoqilgani sababli foizlar ustiga foiz hisoblanadi." : "Kapitalizatsiyani yoqsangiz, stavka +0,2% ga oshadi."}`,
        `<strong>Likvidlik va Kafolat:</strong> Omonatingiz Omonatlarni kafolatlash agentligi tomonidan sug'urtalangan. ${hasWithdraw ? "Omonat ochilganiga 1 oy to'lgach, 100 000 so'm qoldirib foizlarni yo'qotmasdan pul yechishingiz mumkin." : "Muddatidan oldin yopilsa foizlar pasaytirilgan stavkada qayta hisoblanadi."}`,
        goal === 'monthly_card'
            ? `<strong>AI Maqsad Tavsiyasi (Oylik daromad):</strong> Har oy omonat ochilgan sanada kartangizga o'rtacha <strong>${formatCurr(totalProfit / selectedMonths)}</strong> sof daromad tushib turadi.`
            : goal === 'flexible_save'
            ? `<strong>AI Maqsad Tavsiyasi (Moslashuvchan jamg'arma):</strong> Katta xarid uchun pul yig'ishda "To'ldirish" va "Qisman yechish" opsiyalarini yoqish eng xavfsiz yechimdir.`
            : `<strong>AI Maqsad Tavsiyasi (Maksimal foyda):</strong> TBC Bank'da 3 va 6 oylik muddatlar eng yuqori stavkaga (17,0% + 0,2% kapitalizatsiya) ega — muddat tugagach avtomatik uzaytirish orqali yuqori daromadni saqlab qolish mumkin.`
    ];
    document.getElementById('aiInsightsList').innerHTML = aiNotes.map(n => `<li>${n}</li>`).join('');

    // Render 3 TBC Deposit Configurations Table
    renderTBCTypesComparison(principal, selectedMonths, baseRate, monthlyAdd);

    // Render Charts
    renderCharts(labels, invSeries, balSeries, principal, hasCap);
}

function renderTBCTypesComparison(principal, months, rateBase, monthlyAdd) {
    const configs = currency === 'UZS' ? [
        { name: "1. To'ldirish va yechib olish imkoniyatisiz", limit: "5 mlrd so'm", rate: rateBase + 0.2, ops: "Yo'q / Yo'q", addMonthly: 0, badge: "badge-best", tag: "Eng yuqori daromad" },
        { name: "2. To'ldiriladigan (yechib olish imkoniyatisiz)", limit: "2 mlrd so'm", rate: rateBase - 0.3, ops: "Mavjud / Yo'q", addMonthly: monthlyAdd || 500000, badge: "badge-good", tag: "Jamg'arma uchun optimal" },
        { name: "3. To'ldiriladigan va qisman pul yechiladigan", limit: "1 mlrd so'm", rate: rateBase - 1.0, ops: "Mavjud / 1 oydan so'ng", addMonthly: monthlyAdd || 500000, badge: "badge-std", tag: "Maksimal moslashuvchan" }
    ] : [
        { name: "1. USD Muddatli To'ldiriladigan", limit: "$50 000", rate: rateBase + 0.2, ops: "Mavjud / Yo'q", addMonthly: monthlyAdd || 200, badge: "badge-best", tag: "Valyuta jamg'armasi" },
        { name: "2. USD Klassik (To'ldirishsiz)", limit: "$50 000", rate: rateBase, ops: "Yo'q / Yo'q", addMonthly: 0, badge: "badge-good", tag: "Barqaror daromad" }
    ];

    document.getElementById('tbcTypesBody').innerHTML = configs.map(c => {
        const mRate = (c.rate / 100) / 12;
        let bal = principal;
        let inv = principal;
        for (let m = 1; m <= months; m++) {
            const add = m === 1 ? 0 : c.addMonthly;
            inv += add;
            bal = (bal + add) * (1 + mRate);
        }
        const profit = bal - inv;
        return `
            <tr>
                <td><strong>${c.name}</strong></td>
                <td>${c.limit}</td>
                <td><strong>${c.rate.toFixed(1).replace('.', ',')}%</strong></td>
                <td>${c.ops}</td>
                <td class="text-green">+${formatCurr(profit)}</td>
                <td><span class="badge ${c.badge}">${c.tag}</span></td>
            </tr>
        `;
    }).join('');
}

function renderCharts(labels, invSeries, balSeries, principal, hasCap) {
    const ctx1 = document.getElementById('tbcGrowthChart').getContext('2d');
    if (growthChart) growthChart.destroy();
    growthChart = new Chart(ctx1, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: "Jami balans (Asosiy + Foiz)",
                    data: balSeries,
                    borderColor: '#00A3E0',
                    backgroundColor: 'rgba(0, 163, 224, 0.14)',
                    fill: true,
                    tension: 0.3
                },
                {
                    label: "Kiritilgan mablag'",
                    data: invSeries,
                    borderColor: '#0B1F3A',
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.2
                }
            ]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'bottom' } }
        }
    });

    const termsList = tbcRates[currency];
    const termLabels = termsList.map(t => t.months + ' oy (' + t.rate + '%)');
    const termProfits = termsList.map(t => {
        const r = ((t.rate + (hasCap ? 0.2 : 0)) / 100) / 12;
        return Math.round(principal * (Math.pow(1 + r, t.months) - 1));
    });

    const ctx2 = document.getElementById('tbcTermsChart').getContext('2d');
    if (termsChart) termsChart.destroy();
    termsChart = new Chart(ctx2, {
        type: 'bar',
        data: {
            labels: termLabels,
            datasets: [{
                label: "Kutilayotgan sof foiz daromadi",
                data: termProfits,
                backgroundColor: ['#00A3E0', '#0284C7', '#0369A1', '#0B1F3A'],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

// Initialize
renderDurationPills();
recalculateTBC();
