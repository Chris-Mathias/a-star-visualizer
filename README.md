# A* Visualizer

Visualizador web do algoritmo de busca **A\*** em labirintos gerados automaticamente. A busca é
executada no servidor e animada no navegador em tempo real, passo a passo, via WebSocket.

Projeto do curso de Ciência da Computação da UNIJUÍ (2025).

## Funcionalidades

- **Geração de labirintos** de qualquer largura e altura, por backtracking recursivo, com um
  controle de *imperfeição* que abre passagens extras e cria mais de um caminho possível.
- **Animação da busca** em tempo real, com velocidade ajustável: nós abertos, nós fechados e o
  caminho final.
- **Três heurísticas**: Manhattan, Euclidiana e Octile.
- **Comparação lado a lado** (`/compare`): as três heurísticas resolvem o mesmo labirinto ao mesmo
  tempo.
- **Métricas** de cada busca: comprimento do caminho, custo e número de nós expandidos.

## Tecnologias

- **Back-end:** Python, Flask, Flask-SocketIO (eventlet)
- **Front-end:** HTML, CSS e JavaScript, com Socket.IO no cliente

## Como executar

Requer Python 3.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 app.py
```

Abra `http://localhost:5000` para o visualizador e `http://localhost:5000/compare` para a
comparação de heurísticas.

## Como funciona

O servidor gera o labirinto e executa o A\* com uma fila de prioridade (`heapq`) ordenada por
`f = g + h`, em que `g` é o custo do caminho até o nó e `h` a estimativa da heurística escolhida.
A cada iteração, ele envia ao navegador os nós abertos e fechados por Socket.IO, e o front-end
desenha o progresso na grade.
