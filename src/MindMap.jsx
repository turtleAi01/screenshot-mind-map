import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  ConnectionMode,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const RING = 270; // distance between levels

function MindNode({ data }) {
  return (
    <div className={`mind-node ${data.kind}`} dir="auto">
      {/* hidden centre handles: tree edges run centre-to-centre */}
      <Handle id="c" type="target" position={Position.Top} className="h-centre" isConnectable={false} />
      <Handle id="c" type="source" position={Position.Bottom} className="h-centre" isConnectable={false} />
      <span className="mn-label">{data.label}</span>
      {data.sub && <span className="mn-sub">{data.sub}</span>}
      {data.kind === 'item' && <Handle id="link" type="source" position={Position.Bottom} className="h-link" />}
    </div>
  );
}
const nodeTypes = { mind: MindNode };

/** Radial tree layout. Saved positions always win over computed ones. */
function build(t, items, categories, links, selected) {
  const doneItems = items.filter((i) => i.status === 'done');
  const children = { root: [] };
  categories.forEach((c) => (children[`cat:${c.id}`] = []));
  categories.forEach((c) => {
    const parent = c.parentId && children[`cat:${c.parentId}`] ? `cat:${c.parentId}` : 'root';
    children[parent].push(`cat:${c.id}`);
  });
  doneItems.forEach((i) => {
    const parent = i.categoryId && children[`cat:${i.categoryId}`] ? `cat:${i.categoryId}` : 'root';
    children[parent].push(`item:${i.id}`);
  });

  const leaves = (id) => {
    const kids = children[id];
    return !kids || kids.length === 0 ? 1 : kids.reduce((n, k) => n + leaves(k), 0);
  };

  const computed = { root: { x: 0, y: 0 } };
  const place = (id, a0, a1, depth) => {
    const kids = children[id] || [];
    const total = kids.reduce((n, k) => n + leaves(k), 0) || 1;
    let a = a0;
    kids.forEach((k) => {
      const span = ((a1 - a0) * leaves(k)) / total;
      const mid = a + span / 2;
      const r = RING * depth;
      computed[k] = { x: Math.cos(mid) * r, y: Math.sin(mid) * r };
      place(k, a, a + span, depth + 1);
      a += span;
    });
  };
  place('root', -Math.PI / 2, (3 * Math.PI) / 2, 1);

  const nodes = [{ id: 'root', type: 'mind', position: computed.root, data: { kind: 'root', label: t.root }, selected: false }];
  categories.forEach((c) => {
    const id = `cat:${c.id}`;
    const count = doneItems.filter((i) => i.categoryId === c.id).length;
    nodes.push({
      id,
      type: 'mind',
      position: c.pos || computed[id],
      data: { kind: 'cat', label: c.name, sub: count ? `${count} ${t.notesIn}` : '' },
      selected: selected === id,
    });
  });
  doneItems.forEach((i) => {
    const id = `item:${i.id}`;
    nodes.push({
      id,
      type: 'mind',
      position: i.pos || computed[id],
      data: { kind: 'item', label: i.title || i.imageName },
      selected: selected === id,
    });
  });

  const edges = [];
  Object.entries(children).forEach(([parent, kids]) =>
    kids.forEach((k) =>
      edges.push({ id: `t:${parent}>${k}`, source: parent, target: k, sourceHandle: 'c', targetHandle: 'c', type: 'straight', className: k.startsWith('item:') ? 'edge-item' : 'edge-cat', selectable: false })
    )
  );
  links.forEach((l) => {
    if (nodes.some((n) => n.id === `item:${l.source}`) && nodes.some((n) => n.id === `item:${l.target}`))
      edges.push({ id: `l:${l.id}`, source: `item:${l.source}`, target: `item:${l.target}`, sourceHandle: 'link', targetHandle: 'link', type: 'default', className: 'edge-link', animated: true, selectable: false });
  });
  return { nodes, edges };
}

function Inner({ t, items, categories, links, selected, onSelect, onPosition, onConnect }) {
  const built = useMemo(() => build(t, items, categories, links, selected), [t, items, categories, links, selected]);
  const [nodes, setNodes] = useState(built.nodes);
  const { fitView } = useReactFlow();

  useEffect(() => setNodes(built.nodes), [built]);
  useEffect(() => {
    const id = setTimeout(() => fitView({ padding: 0.2, duration: 300 }), 50);
    return () => clearTimeout(id);
  }, [built.nodes.length, fitView]);

  const onNodesChange = useCallback((changes) => setNodes((n) => applyNodeChanges(changes, n)), []);

  return (
    <ReactFlow
      nodes={nodes}
      edges={built.edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onNodeClick={(_, n) => onSelect(n.id === 'root' ? null : n.id)}
      onPaneClick={() => onSelect(null)}
      onNodeDragStop={(_, n) => n.id !== 'root' && onPosition(n.id, n.position)}
      onConnect={(c) => c.source?.startsWith('item:') && c.target?.startsWith('item:') && onConnect(c.source.slice(5), c.target.slice(5))}
      connectionMode={ConnectionMode.Loose}
      nodesConnectable
      minZoom={0.1}
      maxZoom={2}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={28} size={1.2} />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeColor={(n) => (n.data.kind === 'root' ? '#14292a' : n.data.kind === 'cat' ? '#5f8f72' : '#e0a526')} />
    </ReactFlow>
  );
}

export default function MindMap(props) {
  return (
    <div className="map-wrap">
      <ReactFlowProvider>
        <Inner {...props} />
      </ReactFlowProvider>
      <p className="map-hint">{props.t.connectHint}</p>
    </div>
  );
}
