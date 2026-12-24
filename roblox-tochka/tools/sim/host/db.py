"""База классов Roblox для симулятора: database.json из rbx-dom → db.luau."""
import json, sys
d = json.load(open(sys.argv[1]))
q = lambda s: json.dumps(s, ensure_ascii=False)
def lua(v):
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return repr(v) if v == v and abs(v) != float('inf') else 'math.huge'
    if isinstance(v, str): return '"' + ''.join(c if c.isalnum() or c in ' _-./:' else '\\u{%x}' % ord(c) for c in v) + '"'
    if isinstance(v, list): return '{' + ','.join(map(lua, v)) + '}'
    return 'nil'
def prop(cls, key):
    while cls:
        c = d['Classes'][cls]
        if key in c['Properties']: return c['Properties'][key]
        cls = c.get('Superclass')
OK = {'Bool','String','Float32','Float64','Int32','Int64','Color3','Color3uint8','Vector3','Vector2','UDim','UDim2'}
print('--!nolint\nlocal E, C = {}, {}')
for n, e in d['Enums'].items():
    print('E[%s] = {%s}' % (q(n), ','.join('[%s]=%d' % (q(k), v) for k, v in e['items'].items())))
for n, c in d['Classes'].items():
    P = []
    for k, p in c['Properties'].items():
        t = p['DataType']
        t = 'Enum.' + t['Enum'] if 'Enum' in t else t['Value']
        # «!» — скрипту писать нельзя
        P.append('[%s]=%s' % (q(k), q(t + ('' if p['Scriptability'] in ('ReadWrite', 'Write', 'Custom') else '!'))))
    D = []
    for k, v in c['DefaultProperties'].items():
        (t, v), = v.items()
        if t == 'Enum':
            p = prop(n, k)
            if p and 'Enum' in p['DataType']: D.append('[%s]={"Enum",%d,%s}' % (q(k), v, q(p['DataType']['Enum'])))
        elif t == 'CFrame': D.append('[%s]={"CFrame",0}' % q(k))
        elif t in OK: D.append('[%s]={%s,%s}' % (q(k), q(t), lua(v)))
    print('C[%s] = (function() return {S=%s,P={%s},D={%s}} end)()' % (q(n), q(c['Superclass']) if c.get('Superclass') else 'nil', ','.join(P), ','.join(D)))
print('return { Enums = E, Classes = C }')
