/* Tidewire calendar view: this week's releases by day, with filters, alerts and a detail panel. */
(function () {
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('tw-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('tw-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var timeFmt = { hour: '2-digit', minute: '2-digit', hour12: false };

  // ---------- what each release means. Each entry is written for a reader learning macro, and explains the
  // mechanism, the timing, the usual reaction and its limits. Fields: re (title match), name, publisher, measures,
  // why, context, above/below (reaction if the result is above or below the forecast; tone=true uses hawkish/dovish
  // wording), priced (what markets usually expect), watch (what to check next), caveat, takeaway (one-line summary),
  // sources (publishing bodies). Wording describes typical behaviour, not predictions.
  var GUIDE = [
    { re: /non-farm|nfp|employment change|payroll/i, name: 'Jobs report',
      publisher: 'US Bureau of Labor Statistics (BLS), usually the first Friday of the month.',
      measures: 'Change in nonfarm payroll employment from the employer survey, plus the unemployment rate from the household survey and revisions to the two previous months.',
      why: 'Hiring shows how much demand for labour there is, and wage growth shows how much pay pressure there is. Both feed the inflation outlook. The Federal Reserve has a dual mandate of maximum employment and stable prices, so this report is one of the main inputs to rate expectations.',
      context: 'Read the number against the consensus forecast, not against zero. A gain of 150,000 jobs can be a disappointment in a month when 200,000 was expected. The unemployment rate and average hourly earnings in the same release often matter as much as the headline.',
      above: 'Stronger hiring tends to lift the dollar and short-term yields as markets trim rate-cut expectations. Equities can go either way: strong growth helps earnings, but higher rates weigh on valuations.',
      below: 'Weaker hiring tends to pull yields and the dollar lower as markets bring rate cuts forward, and can support gold. A sharp, broad weakening can raise recession fears, which usually hurts stocks.',
      priced: 'Economists publish consensus forecasts in the days before, and rate futures usually already reflect the expected trend. Markets react to the gap between the actual figure and the consensus.',
      watch: 'Revisions to the previous two months (a large revision can change the picture more than the headline), average hourly earnings, labour force participation, and the household survey unemployment rate.',
      caveat: 'The first estimate is revised substantially, and single months are distorted by strikes, weather and seasonal adjustment. Where possible, judge the three-month average.',
      takeaway: 'The jobs report is judged against expectations and shifts the odds of the next rate move; revisions and wages often matter as much as the headline.',
      sources: 'BLS Employment Situation report; Federal Reserve statements on its employment and inflation goals.' },
    { re: /unemployment|jobless|claimant|claims/i, name: 'Unemployment',
      publisher: 'US Bureau of Labor Statistics for the unemployment rate (released with the jobs report); US Department of Labor for weekly initial jobless claims, published on Thursdays; Eurostat for euro-area unemployment.',
      measures: 'The unemployment rate is the share of the labour force that is jobless and actively looking for work. Initial jobless claims count new applications for unemployment insurance in the previous week.',
      why: 'Rising unemployment is the clearest sign that the economy is cooling. Sustained rises have historically come before recessions, which is why markets and central banks watch it closely.',
      context: 'Weekly claims are noisy, so the four-week average is more informative than any single week. The unemployment rate can also fall because people leave the labour force, so check participation as well.',
      above: 'A higher unemployment rate or rising claims is usually read as a cooling labour market. Rate-cut expectations rise, so yields and the currency tend to fall, and gold may rise.',
      below: 'A lower rate or falling claims points to a tight labour market. That tends to support the currency and yields, as markets keep rate expectations firmer.',
      priced: 'The trend is well telegraphed by consensus and by the jobs report. A single weekly claims print usually moves markets less than a clear change in the four-week trend.',
      watch: 'Continuing claims, the four-week claims average, labour force participation, and the duration of unemployment.',
      caveat: 'A rise of a few tenths in the rate can happen without a recession, and the rate can also fall for poor reasons.',
      takeaway: 'Unemployment is a turning-point indicator: a sustained rise matters far more than one weekly figure.',
      sources: 'BLS Employment Situation (unemployment rate); US Department of Labor weekly claims release; Eurostat labour market statistics.' },
    { re: /average hourly earnings|wage|earnings/i, name: 'Wages',
      publisher: 'US Bureau of Labor Statistics, released with the jobs report (average hourly earnings for private nonfarm workers). The BLS Employment Cost Index is a quarterly, smoother measure.',
      measures: 'Average hourly earnings of private-sector workers, usually shown as month-on-month and year-on-year change.',
      why: 'Wage growth is a key input to services inflation, which central banks find hard to bring down once it is established. Firms pass labour costs into prices when they cannot offset them with productivity gains.',
      context: 'The monthly figure is noisy and affected by the mix of jobs added. Three-month annualised figures and the Employment Cost Index give a steadier picture.',
      above: 'Faster wage growth raises the risk that inflation stays high, so rate expectations rise and the currency and yields tend to firm.',
      below: 'Slower wage growth eases inflation worries. That tends to lower yields and the currency, and can support equities that are sensitive to lower rates.',
      priced: 'Consensus forecasts exist, but the monthly number is volatile, so markets often look through single months unless the trend changes.',
      watch: 'Three-month annualised wage growth, the Employment Cost Index, and productivity. Wages rising faster than productivity add to cost pressure.',
      caveat: 'Average hourly earnings can rise simply because lower-paid workers were laid off. That is a composition effect, not a pay rise.',
      takeaway: 'Wages matter for their trend, because sticky wage growth keeps services inflation higher for longer.',
      sources: 'BLS Employment Situation (average hourly earnings); BLS Employment Cost Index.' },
    { re: /\bcpi|consumer price|hicp/i, name: 'Consumer inflation',
      publisher: 'US Bureau of Labor Statistics (CPI); Eurostat (HICP for the euro area); UK Office for National Statistics (CPI).',
      measures: 'Change in the prices of a fixed basket of goods and services bought by households. Core CPI excludes food and energy, which are volatile.',
      why: 'Inflation determines whether central banks can cut rates, and it changes households real incomes. Core measures, especially services excluding housing, are what policymakers watch most closely.',
      context: 'Headline inflation depends heavily on energy prices, which central banks usually look through. The monthly core reading is the one that shifts policy expectations, and a tenth of a percentage point can matter.',
      above: 'Hotter-than-expected inflation raises expectations of higher or longer-lasting rates. That tends to lift the currency and yields, and to weigh on gold and on long-duration growth stocks.',
      below: 'Cooler inflation brings rate cuts forward. Yields and the currency tend to fall, while gold and growth stocks often gain.',
      priced: 'Core forecasts are widely published, and rate futures move in the hours before the release, so the reaction depends on the surprise in the core reading.',
      watch: 'Core services excluding housing, shelter costs, and the three-month annualised core rate, which show whether the underlying trend is changing.',
      caveat: 'One-off items such as airfares and used cars can distort a single month, and seasonal adjustment revisions can change the story.',
      takeaway: 'The core reading relative to the forecast is what moves rate expectations; the headline is mostly driven by energy.',
      sources: 'BLS Consumer Price Index; Eurostat HICP; ONS consumer price inflation.' },
    { re: /\bppi|producer price/i, name: 'Producer prices',
      publisher: 'US Bureau of Labor Statistics (Producer Price Index).',
      measures: 'Prices received by domestic producers and wholesalers at different stages of production. The final-demand measure is the headline.',
      why: 'Producer prices are an early read on the pipeline of cost pressure. Some components feed directly into the consumer spending measures that the Federal Reserve targets.',
      context: 'The link to consumer prices is looser than for CPI. Trade and energy margins make the headline volatile, so the core final-demand figure is more useful.',
      above: 'A firmer core reading is a mild hawkish signal, nudging yields and the currency up a little.',
      below: 'A softer core reading is a mild dovish signal, with small falls in yields and the currency.',
      priced: 'Markets pay limited attention unless the core figure surprises by a clear margin.',
      watch: 'Core final-demand producer prices, and trade services margins, which can distort the headline.',
      caveat: 'The headline swings with energy and can mislead on its own.',
      takeaway: 'A secondary inflation signal: it matters mainly when the core measure surprises alongside CPI.',
      sources: 'BLS Producer Price Index.' },
    { re: /\bpce/i, name: 'PCE inflation',
      publisher: 'US Bureau of Economic Analysis (BEA), within the personal income and outlays release, usually late in the month.',
      measures: 'The price index for consumer spending. Core PCE excludes food and energy and is the inflation measure the Federal Reserve uses against its 2 percent objective.',
      why: 'Core PCE is the official yardstick for the Federal Reserve inflation target, and the projections in its Summary of Economic Projections are framed in PCE terms. Its broader basket can also differ from CPI in tone.',
      context: 'Most of the monthly PCE figure is estimated from CPI and PPI released earlier, so the surprise element is usually smaller than for CPI. Markets have already priced much of it.',
      above: 'A firmer core PCE reading reinforces a tighter policy stance. The dollar and yields tend to rise, and gold tends to fall.',
      below: 'A softer core PCE reading supports easier policy. The dollar and yields tend to fall, and gold tends to firm.',
      priced: 'Largely known from CPI and PPI before release, so the reaction is usually modest.',
      watch: 'Core PCE month-on-month and the three-month annualised rate, plus revisions to prior months.',
      caveat: 'Revisions are common and can change the trend.',
      takeaway: 'The Federal Reserve official inflation yardstick: usually anticipated, so the surprise is what matters.',
      sources: 'BEA Personal Income and Outlays; Federal Reserve Summary of Economic Projections.' },
    { re: /gdp/i, name: 'GDP',
      publisher: 'US Bureau of Economic Analysis (advance quarterly estimate, then revisions); UK Office for National Statistics; Eurostat for the euro area.',
      measures: 'Growth in real output, usually quarter on quarter (annualised in the US). The components are consumer spending, business investment, government spending, net trade and inventories.',
      why: 'GDP is the broadest measure of the economy. It drives earnings expectations, recession odds and the policy outlook.',
      context: 'The first estimate is often revised, sometimes substantially. Final domestic demand, which strips out inventories and trade, is usually a better guide to underlying momentum.',
      above: 'Stronger growth supports the currency and equities, but it can also delay rate cuts, which tempers the move in yields.',
      below: 'Weaker growth raises recession worries. Yields and the currency often fall, while safe havens such as government bonds and gold tend to rise.',
      priced: 'Forecasters update their estimates through the quarter, and nowcasts such as the Atlanta Fed GDPNow model show a likely outcome before release.',
      watch: 'Final sales to private domestic purchasers, consumer spending, and revisions to earlier quarters.',
      caveat: 'Inventory and trade swings can distort the headline, and the first print is only an estimate.',
      takeaway: 'Growth data is judged on underlying demand rather than the headline alone, and it can take several releases to confirm a turn.',
      sources: 'BEA GDP release; ONS GDP; Eurostat GDP; Atlanta Fed GDPNow (nowcast).' },
    { re: /\bpmi|\bism\b/i, name: 'Business survey (PMI)',
      publisher: 'ISM (US manufacturing and services indexes); S&P Global, with HCOB in the euro area, for purchasing managers surveys; China National Bureau of Statistics publishes an official PMI.',
      measures: 'A diffusion index from a survey of purchasing managers. Above 50 means more firms report expansion than contraction; below 50 means contraction.',
      why: 'PMIs are timely and tend to lead official activity data. New orders are the forward-looking part of the survey.',
      context: 'A diffusion index shows breadth, not size. A reading of 51 means only a slight net expansion, however large the individual changes.',
      above: 'Expansion signals support the currency and cyclical stocks, and can firm expectations that the economy is holding up.',
      below: 'A reading below 50 raises slowdown concerns. The currency tends to weaken, and defensive stocks tend to outperform.',
      priced: 'Consensus forecasts exist, and moves are usually modest unless a reading crosses 50 clearly or diverges sharply from expectations.',
      watch: 'New orders, employment, and prices paid, which can signal inflation pressure ahead of CPI.',
      caveat: 'Surveys reflect sentiment, and manufacturing covers a shrinking share of economic activity in many countries.',
      takeaway: 'A timely early read on activity; the direction and new orders matter more than the exact level.',
      sources: 'ISM Manufacturing and Services reports; S&P Global PMI releases; China NBS PMI.' },
    { re: /retail sales/i, name: 'Retail sales',
      publisher: 'US Census Bureau (advance monthly retail trade report).',
      measures: 'Sales at retailers and food services. The headline includes cars and fuel. The control group excludes autos, fuel, building materials and food services, and feeds GDP estimates.',
      why: 'Household spending is the largest part of the US economy, roughly two thirds of output, so retail sales are a direct read on consumer demand.',
      context: 'Nominal sales include price effects. Read the control group or real sales for underlying volume, and compare with trends in card spending data.',
      above: 'Stronger spending supports the currency and consumer-related stocks, and can reduce the case for quick rate cuts.',
      below: 'Weaker spending raises growth concerns, and the currency can weaken as growth expectations are cut.',
      priced: 'Consensus forecasts are widely published, and card-spending trackers often give a preview, so the surprise matters most.',
      watch: 'The control group, real sales growth, and revisions to the prior two months.',
      caveat: 'Price effects, the timing of auto sales and revisions can distort the headline.',
      takeaway: 'A consumer demand signal: the control group, not the headline, is the better guide to underlying growth.',
      sources: 'US Census Bureau Advance Monthly Retail Trade report.' },
    { re: /rate statement|rate decision|cash rate|bank rate|federal funds|refinancing|minimum bid|policy rate|overnight rate|interest rate/i, name: 'Rate decision', tone: true,
      publisher: 'The relevant central bank: the Federal Reserve (FOMC), the ECB, the Bank of England, the Bank of Japan, the Bank of Canada, the RBA and others.',
      measures: 'The policy rate decision, together with the statement, any new economic projections (such as the Fed dot plot), the vote split and the press conference.',
      why: 'The policy rate sets the cost of money across the economy and anchors the path markets expect. Projections and guidance shape the expected path for the next several meetings.',
      context: 'Most decisions are telegraphed in advance through speeches and rate futures. The surprise usually lies in the guidance, the projections, the vote split or a change in the outlook language.',
      above: 'Hawkish: signals rates staying higher for longer. The currency and yields tend to rise, while stocks and gold may come under pressure.',
      below: 'Dovish: signals cuts ahead. The currency and yields tend to fall, while stocks and gold may gain support.',
      priced: 'Rate futures and overnight index swaps show the probability distribution before the meeting. Markets react to the change from that priced path, not to the level of rates.',
      watch: 'Changes in the statement wording, the number of dissenting votes, shifts in the dot plot median, and the press conference questions.',
      caveat: 'An unchanged policy rate can still produce a large move if the expected path changes.',
      takeaway: 'The decision is usually expected; what moves markets is the change in the expected path shown by the guidance and projections.',
      sources: 'Central bank policy statements and press conferences; Federal Reserve Summary of Economic Projections; ECB and Bank of England decision releases.' },
    { re: /fomc|minutes|statement|press conference|monetary policy report|mpc/i, name: 'Central bank communication', tone: true,
      publisher: 'The central bank itself: FOMC minutes (published three weeks after each meeting), monetary policy reports and statements.',
      measures: 'Minutes, monetary policy reports and statements that explain the reasoning behind decisions and the balance of risks.',
      why: 'These documents show how the committee reads the outlook and how it is likely to react to new data, which shapes future decisions.',
      context: 'Minutes are backward-looking, since they describe a meeting that has already happened. Their value lies in how the tone and wording shift from one meeting to the next.',
      above: 'A more hawkish tone, such as more members open to hikes or concern about persistent inflation, tends to lift the currency and yields.',
      below: 'A more dovish tone, such as more members worried about growth or inflation cooling, tends to lower yields and the currency.',
      priced: 'Most of the content is already known from the decision and the press conference, so the reaction is often modest.',
      watch: 'Phrases about how many participants saw a risk, and changes in how data-dependent the bank sounds.',
      caveat: 'The tone of minutes is open to interpretation, and markets can reverse on the next speech.',
      takeaway: 'Shows how officials reason about the path; the change in tone from the previous document matters more than any single phrase.',
      sources: 'FOMC minutes; Federal Reserve monetary policy reports; central bank statements and reports.' },
    { re: /speaks|testifies|speech|remarks|hearing/i, name: 'Speech', tone: true,
      publisher: 'The policymaker, usually a central bank governor, chair or member.',
      measures: 'A public speech, testimony or remarks by a central bank policymaker.',
      why: 'Speeches are a main channel through which central banks signal their thinking between meetings. The chair carries the most weight.',
      context: 'Prepared speeches are carefully worded. The question-and-answer part is often more informative, and a single remark rarely changes the expected path unless it signals a shift in how the bank reacts to data.',
      above: 'Hawkish remarks may lift the currency and yields, especially from the chair or a governor who sets the agenda.',
      below: 'Dovish remarks may weigh on the currency and yields, and support stocks and gold.',
      priced: 'Markets often expect the message in advance, given recent communication and the pre-meeting quiet period.',
      watch: 'The question-and-answer session, changes from the previous speech, and whether other policymakers repeat the message.',
      caveat: 'Individual remarks are often reinterpreted or walked back, so confirm the message at the next policy meeting.',
      takeaway: 'Speeches matter most when they signal a change in the expected path; the chair matters more than other members.',
      sources: 'Central bank speech transcripts and testimony.' },
    { re: /crude|\boil|natural gas|opec/i, name: 'Energy',
      publisher: 'US Energy Information Administration (EIA) weekly petroleum status report, usually on Wednesdays; OPEC monthly oil market report and ministerial decisions.',
      measures: 'Weekly changes in US crude, gasoline and distillate inventories; OPEC production decisions and quotas.',
      why: 'Energy prices feed into headline inflation within months and change the terms of trade between oil exporters and importers. Exporter currencies such as the Canadian dollar and Norwegian krone tend to track oil.',
      context: 'Weekly inventory data is noisy and seasonal, so a single draw or build rarely changes the trend. Supply decisions and geopolitical disruptions usually matter more over time.',
      above: 'A tighter-than-expected supply picture, such as a larger draw or a supply cut, tends to lift oil prices and support exporter currencies, while raising inflation expectations.',
      below: 'A looser picture, such as a build or extra supply, tends to weigh on oil prices and exporter currencies.',
      priced: 'Oil prices move on expectations of supply and demand, so much of an inventory surprise may already be reflected.',
      watch: 'OPEC production decisions, refinery utilisation, and geopolitical risks to supply routes.',
      caveat: 'Oil moves are dominated by expectations and shocks, and weekly stock data is a weak signal on its own.',
      takeaway: 'Energy data moves inflation expectations and exporter currencies; the supply outlook matters more than a single week.',
      sources: 'EIA Weekly Petroleum Status Report; OPEC Monthly Oil Market Report.' },
    { re: /confidence|sentiment/i, name: 'Confidence survey',
      publisher: 'The Conference Board (US consumer confidence); University of Michigan (consumer sentiment, including inflation expectations); GfK (Germany); European Commission (economic sentiment indicator).',
      measures: 'Surveyed views on current conditions and expectations for the future. Some surveys also ask about expected inflation.',
      why: 'Sentiment can lead spending decisions, and inflation expectations matter to central banks because they can influence how prices are set.',
      context: 'Sentiment often diverges from actual spending, and it can be affected by political views and by the prices people see day to day.',
      above: 'Better sentiment gives a small lift to the currency and risk appetite. Lower expected inflation in the survey can ease policy worries.',
      below: 'Weaker sentiment is a small drag on the currency and consumer-related stocks, and higher expected inflation adds to policy concern.',
      priced: 'Survey consensus is seldom followed closely, so the reaction is usually modest.',
      watch: 'The expectations components, the one-year and longer-run inflation expectations, and the labour-market questions.',
      caveat: 'This is soft data: it often moves markets less than hard data and can mislead about actual spending.',
      takeaway: 'A softer signal that is most useful when inflation expectations move, not just the headline index.',
      sources: 'The Conference Board consumer confidence; University of Michigan consumer sentiment; European Commission economic sentiment indicator.' },
    { re: /trade balance|current account|exports|imports/i, name: 'Trade',
      publisher: 'US Census Bureau and BEA (international trade in goods and services); Eurostat for the euro area; China customs data.',
      measures: 'Exports minus imports for goods and services, or the wider current-account balance.',
      why: 'Net trade feeds directly into GDP and reflects competitiveness and demand in other countries.',
      context: 'Tariffs, and importers front-loading purchases ahead of tariff changes, can distort monthly flows. The effect of a weaker currency on the trade balance is slow and lagged.',
      above: 'A better-than-expected balance adds a little to growth and can modestly support the currency.',
      below: 'A worse balance is a small drag on growth and can modestly weigh on the currency.',
      priced: 'Consensus forecasts are usually close to the outcome, so the reaction is typically small.',
      watch: 'Trade in goods excluding gold, and trade with major partners, which show where a change is coming from.',
      caveat: 'Large one-off shipments and tariff timing can swing the figure without changing the underlying trend.',
      takeaway: 'Usually minor for markets; it matters more for export-driven economies and when tariffs are changing.',
      sources: 'US Census Bureau and BEA trade release; Eurostat trade statistics.' },
    { re: /housing|home sales|building permits|starts|house price/i, name: 'Housing',
      publisher: 'US Census Bureau (housing starts, building permits, new home sales); National Association of Realtors (existing home sales); S&P Dow Jones Indices (Case-Shiller house prices).',
      measures: 'Activity and prices in the housing market: construction starts and permits, home sales and house price indexes.',
      why: 'Housing is one of the most rate-sensitive sectors, and it shows how mortgage rates are affecting households and construction.',
      context: 'Mortgage rates feed through to housing with a lag. Existing home sales can be low when owners with cheap mortgages stay put, so read them with that in mind.',
      above: 'Stronger housing activity gives a small support to growth expectations and to building-related stocks.',
      below: 'Weaker housing activity is a minor drag and can add to slowdown worries.',
      priced: 'Housing data usually moves markets less than other releases, unless it is far from expectations.',
      watch: 'Building permits, which lead starts, and mortgage rate moves ahead of the next report.',
      caveat: 'Monthly housing figures are volatile and often revised.',
      takeaway: 'A rate-sensitive sector that reflects how financial conditions are biting; rarely a major market mover on its own.',
      sources: 'US Census Bureau new residential construction and new home sales; National Association of Realtors existing home sales; S&P Dow Jones Indices Case-Shiller index.' },
    { re: /industrial|manufacturing|factory|durable|production|orders/i, name: 'Industry',
      publisher: 'US Census Bureau (factory orders and durable goods); Federal Reserve Board (industrial production).',
      measures: 'Factory output and orders. Core capital goods orders, which exclude defence and aircraft, are used as a proxy for business investment.',
      why: 'Business investment is a key part of the cycle and shows how firms see future demand.',
      context: 'Aircraft and defence orders are lumpy and can distort the headline, which is why core capital goods are watched.',
      above: 'Stronger orders give a small support to the currency and cyclical stocks.',
      below: 'Weaker orders are a small drag on cyclical sectors and on the currency.',
      priced: 'Usually a modest market impact unless the core orders measure moves sharply.',
      watch: 'Core capital goods orders and shipments, which feed into GDP.',
      caveat: 'Single-month orders are volatile and often revised.',
      takeaway: 'A business-investment signal; core capital goods matter more than the headline total.',
      sources: 'US Census Bureau manufacturers shipments, inventories and orders; Federal Reserve industrial production.' },
    { re: /bank holiday|holiday/i, name: 'Market holiday',
      publisher: 'Exchange and central bank holiday calendars.',
      measures: 'Markets in this country are closed or trading is thin.',
      why: 'Holiday closures reduce liquidity, and moves in other markets can look exaggerated when they are thin.',
      context: 'Check the local exchange calendar before trading.',
      above: '—', below: '—', priced: '—', watch: '—', caveat: '—',
      takeaway: 'Thin liquidity: moves elsewhere can look exaggerated.',
      sources: 'Exchange holiday calendars.' }
  ];
  var FALLBACK = { name: 'Release', publisher: 'The statistics agency or institution that publishes the release.',
    measures: 'A scheduled economic release.',
    why: 'Results far from the consensus can move the related currency and rate expectations.',
    context: 'Look up the publishing agency and its methodology notes to see what the number measures.',
    above: 'Above forecast: whether that is good or bad depends on what the release measures; check the context.',
    below: 'Below forecast: whether that is good or bad depends on what the release measures; check the context.',
    priced: 'Consensus forecasts usually exist; the reaction depends on the gap between the result and them.',
    watch: 'Revisions and the detail behind the headline.',
    caveat: 'Without a known release type, the reading is generic.',
    takeaway: 'A scheduled release: judge it against the consensus rather than in isolation.',
    sources: 'The publishing agency.' };
  var MOVES = { USD: 'the US dollar, US Treasury yields, gold and US stock indices', EUR: 'the euro (EUR/USD) and German bond yields', GBP: 'the pound and UK gilts', JPY: 'the yen (USD/JPY) and Japanese government bonds', CAD: 'the Canadian dollar and oil-linked assets', AUD: 'the Australian dollar and commodities', NZD: 'the New Zealand dollar', CHF: 'the Swiss franc', CNY: 'Chinese assets, commodities and the Australian dollar', All: 'markets broadly' };
  var NAMES = { USD: 'United States', EUR: 'Eurozone', GBP: 'United Kingdom', JPY: 'Japan', CAD: 'Canada', AUD: 'Australia', NZD: 'New Zealand', CHF: 'Switzerland', CNY: 'China', All: 'Global' };

  function guide(e) { return GUIDE.filter(function (g) { return g.re.test(e.title); })[0] || FALLBACK; }
  function unitOf(s) { var m = /[kmbt%]/i.exec(s || ''); return m ? m[0].toUpperCase() : ''; }
  function num(s) { if (!s) return null; var m = /([+-]?\d+(?:\.\d+)?)\s*([kmbt%]?)/i.exec(s); if (!m) return null; var v = parseFloat(m[1]), u = m[2].toUpperCase(); return v * (u === 'K' ? 1e3 : u === 'M' ? 1e6 : u === 'B' ? 1e9 : u === 'T' ? 1e12 : 1); }
  function section(title, body) { return body && body !== '—' ? '<h4>' + title + '</h4><p>' + body + '</p>' : ''; }
  function details(e) {
    var g = guide(e), now = Date.now();
    var h = '<div class="d-top"><span class="d-ccy">' + esc(e.country) + '</span><span class="cx-tag imp' + (e.impact === 'High' ? 3 : e.impact === 'Medium' ? 2 : 1) + '">' + esc(e.impact) + ' impact</span><span class="cx-tag">' + esc(g.name) + '</span></div>';
    h += '<h3 class="d-title">' + esc(e.title) + '</h3>';
    h += '<p class="d-when">' + new Date(e.t).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false }) + ' · ' + (e.t > now ? fmtIn(e.t - now) : 'already released') + ' · ' + (NAMES[e.country] || esc(e.country)) + '</p>';
    h += '<p class="d-take"><b>Takeaway:</b> ' + g.takeaway + '</p>';
    if (e.forecast || e.previous) {
      var f = num(e.forecast), p = num(e.previous), sameUnit = unitOf(e.forecast) === unitOf(e.previous);
      h += '<div class="d-nums"><div><span>Forecast</span><b>' + esc(e.forecast || '–') + '</b></div><div><span>Previous</span><b>' + esc(e.previous || '–') + '</b></div><div><span>Expected change</span><b>' + (f != null && p != null && sameUnit ? (f > p ? '▲ higher' : f < p ? '▼ lower' : '= same') : '–') + '</b></div></div>';
    }
    h += section('What it measures', g.measures);
    h += section('Who publishes it', g.publisher);
    h += section('Why it matters', g.why);
    h += section('Reading the number', g.context);
    if (g.above !== '—') {
      h += section(g.tone ? 'If the tone is hawkish' : 'If it comes in above the forecast', g.above);
      h += section(g.tone ? 'If the tone is dovish' : 'If it comes in below the forecast', g.below);
    }
    h += section('Mainly moves', (MOVES[e.country] || 'the related currency') + '.');
    h += section('What is usually priced in', g.priced);
    h += section('What to check next', g.watch);
    h += section('Caveats', g.caveat);
    h += section('Sources', g.sources);
    h += newsFor(e, g.name);
    var same = cal.filter(function (o) { return o !== e && o.country === e.country && o.t > now && o.impact !== 'Holiday'; }).slice(0, 3);
    if (same.length) h += '<h4>Next ' + esc(e.country) + ' releases</h4><ul class="cx-ev">' + same.map(function (o) { return '<li><span class="mono">' + new Date(o.t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + '</span> ' + esc(o.title) + ' <em>' + o.impact + '</em></li>'; }).join('') + '</ul>';
    h += '<p class="d-actions"><button class="t-btn" type="button" data-ics="' + cal.indexOf(e) + '">Add to my calendar</button></p>';
    h += '<p class="t-fine">' + (e.t <= now ? 'This saved calendar has no actual figure; check the news wire for the result. ' : '') + 'Explanations describe typical market mechanisms and how to read the release, not predictions. Information only, not investment advice.</p>';
    return h;
  }

  // ---------- headlines from the news wire (saved in this browser when the wire page loads)
  var REGION_WORDS = { USD: ['fed', 'federal reserve', 'u.s.', ' us ', 'powell', 'dollar', 'treasury', 'america', 'wall street'], EUR: ['ecb', 'euro', 'lagarde', 'germany', 'german', 'france', 'eurozone'], GBP: ['bank of england', 'boe', ' uk ', 'britain', 'british', 'sterling', 'pound'], JPY: ['japan', 'boj', 'yen', 'tokyo'], CAD: ['canada', 'canadian', 'bank of canada'], AUD: ['australia', 'australian', 'rba'], NZD: ['new zealand', 'rbnz', 'kiwi'], CHF: ['swiss', 'snb', 'franc'], CNY: ['china', 'chinese', 'pboc', 'yuan', 'beijing'], All: ['opec', 'oil', 'global'] };
  var TOPIC_WORDS = { 'Jobs report': ['job', 'payroll', 'employment', 'labor', 'labour', 'hiring'], 'Unemployment': ['unemployment', 'jobless', 'job'], 'Wages': ['wage', 'earnings', 'pay'], 'Consumer inflation': ['inflation', 'cpi', 'prices'], 'Producer prices': ['inflation', 'producer', 'prices'], 'PCE inflation': ['inflation', 'pce', 'prices'], 'GDP': ['gdp', 'growth', 'economy', 'recession'], 'Business survey (PMI)': ['pmi', 'manufacturing', 'factory', 'services', 'activity'], 'Retail sales': ['retail', 'consumer', 'spending', 'sales'], 'Rate decision': ['rate', 'central bank', 'policy', 'cut', 'hike'], 'Central bank communication': ['rate', 'central bank', 'policy', 'minutes'], 'Speech': ['rate', 'central bank', 'policy', 'says', 'said'], 'Energy': ['oil', 'crude', 'opec', 'gas'], 'Trade': ['trade', 'export', 'import', 'tariff'], 'Housing': ['housing', 'home', 'mortgage'], 'Industry': ['industrial', 'factory', 'manufacturing', 'output'] };
  var GENERIC = ['speaks', 'president', 'designate', 'governor', 'member', 'flash', 'final', 'prelim', 'estimate', 'change', 'index', 'rate', 'statement', 'conference', 'press', 'monetary', 'policy'];
  // Whole-word match, as in wire.js: 'euro' must not match 'Europe'.
  function kwHit(t, k) {
    var core = k.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var tail = /\s$/.test(k) ? '(?![a-z])' : '(?:s|es|ed|d|ing|ion|ions|ies|ation)?(?![a-z])';
    return new RegExp('(?:^|[^a-z])' + core + tail).test(t);
  }
  function newsFor(e, kind) {
    var cache = savedNews();
    if (!cache || !cache.items || !cache.items.length) return '<h4>In the news</h4><p>' + (newsState === 'loading' ? 'Loading today\'s headlines…' : 'The news source is busy right now; matching headlines will appear here once it answers (it retries every few minutes).') + '</p>';
    var reg = REGION_WORDS[e.country] || [], top = TOPIC_WORDS[kind] || [];
    var names = e.title.toLowerCase().split(/[^a-z]+/).filter(function (w) { return w.length >= 5 && GENERIC.indexOf(w) < 0; });
    var hits = cache.items.map(function (n) {
      var t = ' ' + n.title.toLowerCase() + ' ', s = 0;
      if (reg.some(function (w) { return kwHit(t, w); })) s += 1;
      if (top.some(function (w) { return kwHit(t, w); })) s += 1;
      if (names.some(function (w) { return kwHit(t, w); })) s += 2;
      return { n: n, s: s };
    }).filter(function (x) { return x.s >= 2; }).sort(function (a, b) { return b.s - a.s || b.n.t - a.n.t; }).slice(0, 4);
    var age = Math.round((Date.now() - cache.t) / 60000);
    return '<h4>In the news</h4>' + (hits.length ? '<ul class="cx-rel">' + hits.map(function (x) { return '<li>' + (x.n.url ? '<a href="' + esc(x.n.url) + '" target="_blank" rel="noopener">' + esc(x.n.title) + '</a>' : esc(x.n.title)) + ' <em>' + esc(x.n.src || '') + '</em></li>'; }).join('') + '</ul>' : '<p>No matching headline in the latest wire update.</p>') +
      '<p class="t-fine">From the news wire, updated ' + (age < 60 ? age + ' min' : Math.round(age / 60) + ' h') + ' ago · <a href="' + (window.BASE || '/') + 'wire/">open the wire</a>.</p>';
  }

  // ---------- add releases to your own calendar app (.ics file, works with Google, Apple and Outlook)
  function icsTime(t) { return new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'); }
  function icsText(s) { return String(s).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, '\\n'); }
  function downloadIcs(list, name) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tidewire//Economic calendar//EN', 'CALSCALE:GREGORIAN'];
    list.forEach(function (e) {
      lines.push('BEGIN:VEVENT', 'UID:' + e.t + '-' + e.country + '-' + e.title.replace(/[^A-Za-z0-9]/g, '') + '@tidewire', 'DTSTAMP:' + icsTime(Date.now()), 'DTSTART:' + icsTime(e.t), 'DURATION:PT15M',
        'SUMMARY:' + icsText('[' + e.country + '] ' + e.title + ' (' + e.impact + ' impact)'),
        'DESCRIPTION:' + icsText('Forecast: ' + (e.forecast || '–') + '\nPrevious: ' + (e.previous || '–') + '\n' + guide(e).measures),
        'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(e.country + ' ' + e.title + ' in 10 minutes'), 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(list.length + ' release' + (list.length === 1 ? '' : 's') + ' saved — open the file to add ' + (list.length === 1 ? 'it' : 'them') + ' to your calendar');
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-ics]'); if (b) { var e = cal[+b.getAttribute('data-ics')]; if (e) downloadIcs([e], 'tidewire-' + e.country + '-' + e.title.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase() + '.ics'); return; }
    if (ev.target.closest('[data-ics-all]')) {
      var list = cal.filter(function (e) { return passes(e) && e.t > Date.now() && e.impact !== 'Holiday'; });
      if (!list.length) { toast('No upcoming release matches the current filters'); return; }
      downloadIcs(list, 'tidewire-week.ics');
    }
  });

  // ---------- state & rendering
  var newsState = 'loading';
  var cal = [], fImp = store.get('imp', ['High', 'Medium']), fCcy = store.get('ccy', []), fDay = 'all', fQ = '', hidePast = store.get('hidePast', false), selected = null;
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function passes(e) {
    return fImp.indexOf(e.impact) >= 0 && (!fCcy.length || fCcy.indexOf(e.country) >= 0) &&
      (!fQ || e.title.toLowerCase().indexOf(fQ) >= 0 || e.country.toLowerCase() === fQ) && (!hidePast || e.t > Date.now() - 60000);
  }
  function renderDays() {
    var days = [], seen = {};
    cal.forEach(function (e) { var k = dayKey(e.t); if (!seen[k]) { seen[k] = { k: k, t: e.t, n: 0, hi: 0 }; days.push(seen[k]); } if (passes(e)) { seen[k].n++; if (e.impact === 'High') seen[k].hi++; } });
    var today = dayKey(Date.now());
    $('[data-days]').innerHTML = '<button class="day' + (fDay === 'all' ? ' on' : '') + '" role="tab" aria-selected="' + (fDay === 'all') + '" data-day="all"><span class="d-w">Week</span><span class="d-n">All days</span></button>' +
      days.map(function (d) {
        var dt = new Date(d.t);
        return '<button class="day' + (fDay === d.k ? ' on' : '') + (d.k === today ? ' today' : '') + '" role="tab" aria-selected="' + (fDay === d.k) + '" data-day="' + d.k + '"><span class="d-w">' + dt.toLocaleDateString([], { weekday: 'short' }) + (d.k === today ? ' · today' : '') + '</span><span class="d-n">' + dt.toLocaleDateString([], { day: 'numeric', month: 'short' }) + '</span><span class="d-c">' + d.n + ' release' + (d.n === 1 ? '' : 's') + (d.hi ? ' · <b>' + d.hi + ' high</b>' : '') + '</span></button>';
      }).join('');
  }
  function renderFilters() {
    $('[data-imp]').innerHTML = ['High', 'Medium', 'Low', 'Holiday'].map(function (i) { return '<button class="chip imp-' + i.toLowerCase() + (fImp.indexOf(i) >= 0 ? ' on' : '') + '" data-impf="' + i + '"><i></i>' + i + '</button>'; }).join('');
    var ccys = []; cal.forEach(function (e) { if (ccys.indexOf(e.country) < 0) ccys.push(e.country); });
    ccys.sort();
    $('[data-ccy]').innerHTML = '<button class="chip' + (fCcy.length ? '' : ' on') + '" data-ccyf="">All</button>' + ccys.map(function (c) { return '<button class="chip' + (fCcy.indexOf(c) >= 0 ? ' on' : '') + '" data-ccyf="' + c + '" title="' + (NAMES[c] || c) + '">' + (c === 'All' ? 'Global' : c) + '</button>'; }).join('');
  }
  function renderList() {
    var now = Date.now();
    var list = cal.filter(function (e) { return passes(e) && (fDay === 'all' || dayKey(e.t) === fDay); });
    $('[data-list-title]').textContent = fDay === 'all' ? 'All week' : new Date(list[0] ? list[0].t : now).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    if (!list.length) { $('[data-cal]').innerHTML = '<p class="t-empty">No release matches these filters.</p>'; return; }
    var nextT = (cal.filter(function (e) { return passes(e) && e.t > now; })[0] || {}).t;
    var html = '', day = '';
    list.forEach(function (e) {
      var d = new Date(e.t), dk = dayKey(e.t), idx = cal.indexOf(e);
      if (dk !== day && fDay === 'all') { day = dk; html += '<p class="cal-day">' + d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }) + '</p>'; }
      var past = e.t < now - 60000, isNext = e.t === nextT;
      html += '<div class="ce' + (past ? ' past' : '') + (isNext ? ' next' : '') + '"><button class="ce-row' + (selected === idx ? ' on' : '') + '" type="button" data-ev="' + idx + '">' +
        '<span class="ce-time mono">' + (e.impact === 'Holiday' ? 'All day' : d.toLocaleTimeString([], timeFmt)) + '</span>' +
        '<span class="ce-imp imp-' + e.impact.toLowerCase() + '" title="' + e.impact + ' impact"></span><span class="ce-c mono">' + esc(e.country) + '</span>' +
        '<span class="ce-t">' + esc(e.title) + (isNext ? '<em>next · ' + fmtIn(e.t - now) + '</em>' : '') + '</span>' +
        '<span class="ce-f mono" title="Forecast / previous">' + (e.forecast ? esc(e.forecast) : '–') + '<small>' + (e.previous ? esc(e.previous) : '') + '</small></span></button>' +
        '<div class="ce-x" hidden></div></div>';
    });
    $('[data-cal]').innerHTML = '<div class="cal-hd mono"><span>Time</span><span></span><span>Ccy</span><span>Release</span><span>Fcst / prev</span></div>' + html;
  }
  function renderBrief() {
    var now = Date.now(), up = cal.filter(function (e) { return e.t > now && e.impact !== 'Holiday'; });
    var hi = up.filter(function (e) { return e.impact === 'High'; });
    var busiest = {}; up.forEach(function (e) { busiest[e.country] = (busiest[e.country] || 0) + (e.impact === 'High' ? 3 : e.impact === 'Medium' ? 1 : 0); });
    var top = Object.keys(busiest).sort(function (a, b) { return busiest[b] - busiest[a]; }).slice(0, 3);
    var parts = ['<b>' + up.length + ' releases</b> still to come this week, <b>' + hi.length + ' high impact</b>.'];
    if (top.length) parts.push('Busiest: ' + top.map(function (c) { return NAMES[c] || c; }).join(', ') + '.');
    if (hi[0]) parts.push('Next high-impact: <b>' + esc(hi[0].country) + ' ' + esc(hi[0].title) + '</b> ' + fmtIn(hi[0].t - now) + '.');
    $('[data-brief]').innerHTML = parts.join(' ');
  }
  function renderAll() { renderDays(); renderFilters(); renderList(); renderBrief(); }

  // ---------- selecting a release: side panel on wide screens, inline on narrow ones
  var wide = window.matchMedia('(min-width:960px)');
  function select(idx, row) {
    selected = idx;
    $$('.ce-row').forEach(function (r) { r.classList.toggle('on', r === row); });
    $$('.ce-x').forEach(function (x) { if (x !== row.nextElementSibling) { x.hidden = true; x.innerHTML = ''; } });
    var html = details(cal[idx]);
    if (wide.matches) { $('[data-detail-body]').innerHTML = html; }
    else { var x = row.nextElementSibling; var open = !x.hidden; x.innerHTML = open ? '' : html; x.hidden = open; if (open) { row.classList.remove('on'); selected = null; } }
  }
  $('[data-cal]').addEventListener('click', function (e) { var b = e.target.closest('[data-ev]'); if (b) select(+b.getAttribute('data-ev'), b); });
  $('[data-days]').addEventListener('click', function (e) { var b = e.target.closest('[data-day]'); if (!b) return; fDay = b.getAttribute('data-day'); renderDays(); renderList(); });
  $('[data-imp]').addEventListener('click', function (e) { var b = e.target.closest('[data-impf]'); if (!b) return; var v = b.getAttribute('data-impf'), k = fImp.indexOf(v); if (k >= 0) fImp.splice(k, 1); else fImp.push(v); store.set('imp', fImp); renderAll(); });
  $('[data-ccy]').addEventListener('click', function (e) { var b = e.target.closest('[data-ccyf]'); if (!b) return; var v = b.getAttribute('data-ccyf'); if (!v) fCcy = []; else { var k = fCcy.indexOf(v); if (k >= 0) fCcy.splice(k, 1); else fCcy.push(v); } store.set('ccy', fCcy); renderAll(); });
  $('[data-q]').addEventListener('input', function (e) { fQ = e.target.value.trim().toLowerCase(); renderDays(); renderList(); });
  $('[data-hidepast]').checked = hidePast;
  $('[data-hidepast]').addEventListener('change', function (e) { hidePast = e.target.checked; store.set('hidePast', hidePast); renderAll(); });

  // ---------- alerts
  var alertsOn = store.get('calAlert', false), timers = [];
  $('[data-cal-alert]').checked = alertsOn;
  $('[data-cal-alert]').addEventListener('change', function (e) {
    alertsOn = e.target.checked; store.set('calAlert', alertsOn);
    if (alertsOn && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    schedule(); toast(alertsOn ? 'Alerts on while this page is open' : 'Alerts off');
  });
  function schedule() {
    timers.forEach(clearTimeout); timers = [];
    if (!alertsOn) return;
    cal.filter(function (e) { return e.impact === 'High'; }).forEach(function (e) {
      var wait = e.t - 10 * 60000 - Date.now();
      if (wait > 0 && wait < 2147483000) timers.push(setTimeout(function () {
        var body = e.title + (e.forecast ? ' · forecast ' + e.forecast : '');
        toast('In 10 minutes: ' + e.country + ' ' + body);
        if ('Notification' in window && Notification.permission === 'granted') { try { new Notification('In 10 minutes: ' + e.country, { body: body, icon: (window.BASE || '/') + 'assets/favicon.svg' }); } catch (x) {} }
      }, wait));
    });
  }

  // ---------- load
  loadCalendar().then(function (res) {
    cal = res.events;
    var first = cal[0] ? new Date(cal[0].t) : null, stale = cal.length && cal[cal.length - 1].t < Date.now();
    $('[data-cal-src]').textContent = cal.length + ' releases · week of ' + (first ? first.toLocaleDateString([], { day: 'numeric', month: 'short' }) : '?') + (stale ? ' · out of date' : '');
    var today = dayKey(Date.now());
    if (cal.some(function (e) { return dayKey(e.t) === today; })) fDay = today;
    renderAll(); schedule();
    var nx = $('.ce.next .ce-row'); if (nx && wide.matches) select(+nx.getAttribute('data-ev'), nx);
  }).catch(function () { $('[data-cal]').innerHTML = '<p class="t-empty">The calendar could not be loaded.</p>'; $('[data-brief]').textContent = 'The calendar could not be loaded.'; });
  setInterval(function () { if (cal.length && !$('.ce-x:not([hidden])')) { renderDays(); renderList(); renderBrief(); } }, 60000);

  // ---------- today's headlines for the "In the news" section (shared with the news wire page)
  function refreshDetail() {
    if (selected == null || !cal[selected]) return;
    var html = details(cal[selected]);
    if (wide.matches) $('[data-detail-body]').innerHTML = html;
    else { var open = $('.ce-x:not([hidden])'); if (open) open.innerHTML = html; }
  }
  // One retry timer at a time: a new request (from the 15-minute interval) replaces any pending retry,
  // so failures never stack up into several retry loops.
  var newsRetry = null;
  function getNews() {
    clearTimeout(newsRetry); newsRetry = null;
    fetchNews(10).then(function () { newsState = 'ok'; refreshDetail(); })
      .catch(function () { newsState = 'busy'; refreshDetail(); newsRetry = setTimeout(getNews, 3 * 60000); });
  }
  setTimeout(getNews, 1500);
  setInterval(getNews, 15 * 60000);
})();
