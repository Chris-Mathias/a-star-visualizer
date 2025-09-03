document.addEventListener('DOMContentLoaded', () => {
    const socket = io.connect(location.protocol + '//' + document.domain + ':' + location.port);

    const startBtn = document.getElementById('startComparisonBtn');
    const mazeBtn = document.getElementById('mazeBtn');
    const widthInput = document.getElementById('width');
    const heightInput = document.getElementById('height');
    const speedInput = document.getElementById('speed');
    const imperfectionInput = document.getElementById('imperfection');
    const imperfectionValueSpan = document.getElementById('imperfectionValue');

    function validateNumberInput(input) {
        const min = parseInt(input.min);
        const max = parseInt(input.max);
        let value = parseInt(input.value);

        if (isNaN(value)) value = min;
        if (value > max) value = max;
        if (value < min) value = min;
        
        if (value % 2 === 0) {
            value--;
        }

        input.value = value;
    }
    widthInput.addEventListener('change', () => validateNumberInput(widthInput));
    heightInput.addEventListener('change', () => validateNumberInput(heightInput));

    const heuristics = ['manhattan', 'euclidean', 'octile'];
    const canvases = {};
    const contexts = {};
    // --- NOVO ---
    const metricsDisplays = {};

    let M = parseInt(heightInput.value);
    let N = parseInt(widthInput.value);
    let CELL_SIZE;

    const COLORS = { /* ... seu objeto de cores ... */ 
        bg: "white", obstacle: "#2c3e50", path: "#2ecc71",
        open: "rgba(241, 196, 15, 0.5)", closed: "rgba(52, 152, 219, 0.5)",
        start: "#e74c3c", end: "#9b59b6", grid_line: "#ecf0f1"
    };

    let start = { x: 1, y: 1 };
    let end = { x: M - 2, y: N - 2 };
    let obstacles = new Set();
    let isAnimating = false;
    let animationData = {};

    function setupCanvases() {
        M = parseInt(heightInput.value);
        N = parseInt(widthInput.value);
        if (M % 2 === 0) M++;
        if (N % 2 === 0) N++;
        heightInput.value = M;
        widthInput.value = N;

        // --- LÓGICA DE RESPONSIVIDADE ATUALIZADA ---
        const container = document.querySelector('.grid-container');
        if (!container) return;

        // O container do canvas agora tem padding
        const canvasContainer = document.querySelector('.canvas-container');
        const availableWidth = canvasContainer.clientWidth - 48; // Subtrai padding horizontal
        const gap = 24;
        // Largura para cada um dos 3 canvases, considerando 2 gaps
        const gridContainerWidth = Math.floor((availableWidth - (gap * 2)) / 3);

        CELL_SIZE = Math.floor(gridContainerWidth / N);

        start = { x: 1, y: 1 };
        end = { x: M - 2, y: N - 2 };

        heuristics.forEach(h => {
            canvases[h] = document.getElementById(`gridCanvas-${h}`);
            contexts[h] = canvases[h].getContext('2d');

            canvases[h].width = N * CELL_SIZE;
            canvases[h].height = M * CELL_SIZE;

            // Não é mais necessário ajustar o estilo de largura/altura aqui, pois o flexbox cuida disso.

            metricsDisplays[h] = document.getElementById(`metrics-${h}`);
            animationData[h] = {}; 
            clearMetrics(h);
        });

        // É preciso chamar drawAllGrids aqui para atualizar o tamanho após o cálculo
        drawAllGrids();
    }

    // --- NOVA FUNÇÃO para limpar as métricas ---
    function clearMetrics(heuristic) {
        if (metricsDisplays[heuristic]) {
            metricsDisplays[heuristic].innerHTML = `
                <p>Comprimento do Caminho: -</p>
                <p>Custo do Caminho: -</p>
                <p>Nós Expandidos: -</p>
            `;
        }
    }
    
    function drawGrid(heuristic) { /* ... sem alterações ... */
        const ctx = contexts[heuristic];
        const data = animationData[heuristic] || {};
        ctx.clearRect(0, 0, canvases[heuristic].width, canvases[heuristic].height);

        for (let r = 0; r < M; r++) {
            for (let c = 0; c < N; c++) {
                let color = COLORS.bg;
                const key = `${r}-${c}`;

                if (data.open?.has(key)) color = COLORS.open;
                if (data.closed?.has(key)) color = COLORS.closed;
                if (obstacles.has(key)) color = COLORS.obstacle;
                if (data.path?.has(key)) color = COLORS.path;
                if (r === start.x && c === start.y) color = COLORS.start;
                if (r === end.x && c === end.y) color = COLORS.end;
                
                ctx.fillStyle = color;
                ctx.fillRect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
            }
        }
     }
    function drawAllGrids() { heuristics.forEach(h => drawGrid(h)); }
    function setControlsDisabled(state) { /* ... sem alterações ... */ 
        startBtn.disabled = state;
        mazeBtn.disabled = state;
        isAnimating = state;
    }

    async function generateMaze() { /* ... sem alterações ... */ 
        if (isAnimating) return;
        setControlsDisabled(true);
        setupCanvases();
        obstacles.clear();
        
        const response = await fetch('/generate_maze_api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                m: M,
                n: N,
                imperfection: parseFloat(imperfectionInput.value)
            })
        });
        const data = await response.json();
        data.obstacles.forEach(([r, c]) => obstacles.add(`${r}-${c}`));
        
        drawAllGrids();
        setControlsDisabled(false);
    }
    
    startBtn.addEventListener('click', () => {
        if (isAnimating) return;
        setControlsDisabled(true);
        heuristics.forEach(h => { 
            animationData[h] = {}; 
            clearMetrics(h); // Limpa as métricas antes de começar
        });
        drawAllGrids();
        const obstacleArray = Array.from(obstacles).map(obs => obs.split('-').map(Number));
        socket.emit('compare_heuristics', { /* ... sem alterações ... */ 
            m: M, n: N,
            start: [start.x, start.y],
            end: [end.x, end.y],
            obstacles: obstacleArray,
            speed: parseInt(speedInput.value),
            imperfection: parseFloat(imperfectionInput.value)
        });
    });

    mazeBtn.addEventListener('click', generateMaze);
    imperfectionInput.addEventListener('input', (e) => {
        imperfectionValueSpan.textContent = `${Math.round(e.target.value * 100)}%`;
    });

    // --- LISTENER DO SOCKET.IO MODIFICADO ---
    heuristics.forEach(h => {
        socket.on(`update_step_${h}`, (data) => {
            const step = data.step;
            animationData[h] = {
                open: new Set(step.open.map(([r, c]) => `${r}-${c}`)),
                closed: new Set(step.closed.map(([r, c]) => `${r}-${c}`)),
            };
            drawGrid(h);
        });

        socket.on(`solution_path_${h}`, (data) => {
            const metrics = data.metrics;
            animationData[h].path = new Set(data.path.map(([r, c]) => `${r}-${c}`));
            drawGrid(h);
            
            // Atualiza o display de métricas
            if (metricsDisplays[h] && metrics) {
                 metricsDisplays[h].innerHTML = `
                    <p>Caminho: <strong>${metrics.path_length}</strong></p>
                    <p>Custo: <strong>${metrics.path_cost}</strong></p>
                    <p>Nós Expandidos: <strong>${metrics.nodes_expanded}</strong></p>
                `;
            }

            if (heuristics.every(heur => animationData[heur].path)) {
                 setControlsDisabled(false);
            }
        });
    });
    
    setupCanvases();
    generateMaze();
});
