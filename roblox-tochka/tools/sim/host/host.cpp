// Запуск симулятора без Lune: Luau плюс то немногое, что симулятору нужно от системы.
// Типы Roblox, которые считаются миллионами раз (Vector3, CFrame), сделаны здесь, остальные — в lune.luau.
#include "lua.h"
#include "lualib.h"
#include "luacode.h"
#include <cmath>
#include <cstdio>
#include <cstring>
#include <dirent.h>
#include <fstream>
#include <sstream>
#include <string>
#include <sys/stat.h>
#include <vector>
#include <algorithm>

struct CF { float p[3]; float r[9]; };
static int cfMt = LUA_NOREF, cfMethods = LUA_NOREF, vecMethods = LUA_NOREF;

static CF* newCF(lua_State* L) {
    CF* c = (CF*)lua_newuserdata(L, sizeof(CF));
    lua_getref(L, cfMt);
    lua_setmetatable(L, -2);
    return c;
}
static CF* asCF(lua_State* L, int i) {
    if (lua_type(L, i) == LUA_TUSERDATA && lua_getmetatable(L, i)) {
        lua_getref(L, cfMt);
        bool same = lua_rawequal(L, -1, -2);
        lua_pop(L, 2);
        if (same) return (CF*)lua_touserdata(L, i);
    }
    return nullptr;
}
static CF* checkCF(lua_State* L, int i) {
    CF* c = asCF(L, i);
    if (!c) luaL_error(L, "аргумент %d: ждали CFrame, получили %s", i, luaL_typename(L, i));
    return c;
}
static const float* vec(lua_State* L, int i) {
    const float* v = lua_tovector(L, i);
    if (!v) luaL_error(L, "аргумент %d: ждали Vector3, получили %s", i, luaL_typename(L, i));
    return v;
}
static void mul(const CF& a, const CF& b, CF& o) {
    CF t;
    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++) t.r[i*3+j] = a.r[i*3]*b.r[j] + a.r[i*3+1]*b.r[3+j] + a.r[i*3+2]*b.r[6+j];
        t.p[i] = a.r[i*3]*b.p[0] + a.r[i*3+1]*b.p[1] + a.r[i*3+2]*b.p[2] + a.p[i];
    }
    o = t;
}
static CF inv(const CF& a) {
    CF t;
    // настоящая обратная матрица: от простого поворота осей ошибка округления за матч разрастается до бесконечности
    const float* m = a.r;
    float d = m[0]*(m[4]*m[8]-m[5]*m[7]) - m[1]*(m[3]*m[8]-m[5]*m[6]) + m[2]*(m[3]*m[7]-m[4]*m[6]);
    float n[9] = {m[4]*m[8]-m[5]*m[7], m[2]*m[7]-m[1]*m[8], m[1]*m[5]-m[2]*m[4], m[5]*m[6]-m[3]*m[8], m[0]*m[8]-m[2]*m[6], m[2]*m[3]-m[0]*m[5], m[3]*m[7]-m[4]*m[6], m[1]*m[6]-m[0]*m[7], m[0]*m[4]-m[1]*m[3]};
    for (int i = 0; i < 9; i++) t.r[i] = n[i] / d;
    for (int i = 0; i < 3; i++) t.p[i] = -(t.r[i*3]*a.p[0] + t.r[i*3+1]*a.p[1] + t.r[i*3+2]*a.p[2]);
    return t;
}
static void rot(const CF& a, const float* v, float* o) {
    for (int i = 0; i < 3; i++) o[i] = a.r[i*3]*v[0] + a.r[i*3+1]*v[1] + a.r[i*3+2]*v[2];
}
static void toQuat(const CF& c, double* q) {
    const float* r = c.r; double t = r[0] + r[4] + r[8];
    if (t > 0) { double s = sqrt(t + 1) * 2; q[3] = s/4; q[0] = (r[7]-r[5])/s; q[1] = (r[2]-r[6])/s; q[2] = (r[3]-r[1])/s; }
    else if (r[0] > r[4] && r[0] > r[8]) { double s = sqrt(1.0+r[0]-r[4]-r[8])*2; q[3]=(r[7]-r[5])/s; q[0]=s/4; q[1]=(r[1]+r[3])/s; q[2]=(r[2]+r[6])/s; }
    else if (r[4] > r[8]) { double s = sqrt(1.0+r[4]-r[0]-r[8])*2; q[3]=(r[2]-r[6])/s; q[0]=(r[1]+r[3])/s; q[1]=s/4; q[2]=(r[5]+r[7])/s; }
    else { double s = sqrt(1.0+r[8]-r[0]-r[4])*2; q[3]=(r[3]-r[1])/s; q[0]=(r[2]+r[6])/s; q[1]=(r[5]+r[7])/s; q[2]=s/4; }
}
static void fromQuat(const double* q, CF& c) {
    double x=q[0],y=q[1],z=q[2],w=q[3], n = 2/(x*x+y*y+z*z+w*w);
    c.r[0]=1-n*(y*y+z*z); c.r[1]=n*(x*y-z*w); c.r[2]=n*(x*z+y*w);
    c.r[3]=n*(x*y+z*w); c.r[4]=1-n*(x*x+z*z); c.r[5]=n*(y*z-x*w);
    c.r[6]=n*(x*z-y*w); c.r[7]=n*(y*z+x*w); c.r[8]=1-n*(x*x+y*y);
}

static int cf_new(lua_State* L) {
    int n = lua_gettop(L);
    CF t{{0,0,0},{1,0,0,0,1,0,0,0,1}};
    if (n >= 1 && lua_isvector(L, 1)) memcpy(t.p, vec(L, 1), 12);
    else for (int i = 0; i < 3 && i < n; i++) t.p[i] = (float)luaL_checknumber(L, i + 1);
    if (n >= 12) for (int i = 0; i < 9; i++) t.r[i] = (float)luaL_checknumber(L, i + 4);
    else if (n == 7) { double q[4]; for (int i = 0; i < 4; i++) q[i] = luaL_checknumber(L, i + 4); fromQuat(q, t); }
    else if (n == 2 && lua_isvector(L, 2)) luaL_error(L, "CFrame.new(pos, lookAt) устарел");
    *newCF(L) = t;
    return 1;
}
static int cf_angles(lua_State* L) {
    double x = luaL_checknumber(L,1), y = luaL_checknumber(L,2), z = luaL_checknumber(L,3);
    CF a{{0,0,0},{1,0,0,0,(float)cos(x),(float)-sin(x),0,(float)sin(x),(float)cos(x)}};
    CF b{{0,0,0},{(float)cos(y),0,(float)sin(y),0,1,0,(float)-sin(y),0,(float)cos(y)}};
    CF c{{0,0,0},{(float)cos(z),(float)-sin(z),0,(float)sin(z),(float)cos(z),0,0,0,1}};
    CF o; mul(a, b, o); mul(o, c, o);
    *newCF(L) = o;
    return 1;
}
static int cf_yxz(lua_State* L) { // fromOrientation
    double x = luaL_checknumber(L,1), y = luaL_checknumber(L,2), z = luaL_checknumber(L,3);
    CF a{{0,0,0},{1,0,0,0,(float)cos(x),(float)-sin(x),0,(float)sin(x),(float)cos(x)}};
    CF b{{0,0,0},{(float)cos(y),0,(float)sin(y),0,1,0,(float)-sin(y),0,(float)cos(y)}};
    CF c{{0,0,0},{(float)cos(z),(float)-sin(z),0,(float)sin(z),(float)cos(z),0,0,0,1}};
    CF o; mul(b, a, o); mul(o, c, o);
    *newCF(L) = o;
    return 1;
}
static void cross(const float* a, const float* b, float* o) { o[0]=a[1]*b[2]-a[2]*b[1]; o[1]=a[2]*b[0]-a[0]*b[2]; o[2]=a[0]*b[1]-a[1]*b[0]; }
static float norm(float* v) { float m = sqrtf(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]); if (m > 0) { v[0]/=m; v[1]/=m; v[2]/=m; } return m; }
static int cf_look(lua_State* L) {
    const float *a = vec(L,1), *b = vec(L,2);
    float up[3] = {0,1,0};
    if (lua_isvector(L,3)) memcpy(up, vec(L,3), 12);
    float z[3] = {a[0]-b[0], a[1]-b[1], a[2]-b[2]}, x[3], y[3];
    CF t{{a[0],a[1],a[2]},{1,0,0,0,1,0,0,0,1}};
    if (norm(z) > 1e-9f) {
        cross(up, z, x);
        if (norm(x) < 1e-5f) { x[0]=1; x[1]=0; x[2]=0; if (fabsf(z[1]) < 0.9f) { float u[3]={0,0,1}; cross(u,z,x); norm(x);} }
        cross(z, x, y);
        for (int i = 0; i < 3; i++) { t.r[i*3]=x[i]; t.r[i*3+1]=y[i]; t.r[i*3+2]=z[i]; }
    }
    *newCF(L) = t;
    return 1;
}
static int cf_axis(lua_State* L) {
    float v[3]; memcpy(v, vec(L,1), 12); norm(v);
    double a = luaL_checknumber(L,2), s = sin(a/2), q[4] = {v[0]*s, v[1]*s, v[2]*s, cos(a/2)};
    CF t{{0,0,0},{}}; fromQuat(q, t); *newCF(L) = t;
    return 1;
}
static int cf_matrix(lua_State* L) {
    const float *p = vec(L,1), *x = vec(L,2), *y = vec(L,3); float z[3];
    if (lua_isvector(L,4)) memcpy(z, vec(L,4), 12); else { cross(x,y,z); norm(z); }
    CF t; for (int i = 0; i < 3; i++) { t.p[i]=p[i]; t.r[i*3]=x[i]; t.r[i*3+1]=y[i]; t.r[i*3+2]=z[i]; }
    *newCF(L) = t;
    return 1;
}
static int cf_mul(lua_State* L) {
    CF* a = checkCF(L,1);
    if (lua_isvector(L,2)) { float o[3]; rot(*a, vec(L,2), o); lua_pushvector(L, o[0]+a->p[0], o[1]+a->p[1], o[2]+a->p[2]); return 1; }
    CF x = *a, y = *checkCF(L,2), o; mul(x, y, o); *newCF(L) = o;
    return 1;
}
static int cf_add(lua_State* L) { CF t = *checkCF(L,1); const float* v = vec(L,2); for (int i=0;i<3;i++) t.p[i]+=v[i]; *newCF(L) = t; return 1; }
static int cf_sub(lua_State* L) { CF t = *checkCF(L,1); const float* v = vec(L,2); for (int i=0;i<3;i++) t.p[i]-=v[i]; *newCF(L) = t; return 1; }
static int cf_eq(lua_State* L) { CF *a = asCF(L,1), *b = asCF(L,2); lua_pushboolean(L, a && b && !memcmp(a, b, sizeof(CF))); return 1; }
static int cf_str(lua_State* L) { CF* c = checkCF(L,1); lua_pushfstring(L, "%f, %f, %f", c->p[0], c->p[1], c->p[2]); return 1; }
static int cf_index(lua_State* L) {
    CF* c = checkCF(L,1); const char* k = luaL_checkstring(L,2); const float* r = c->r;
    if (!strcmp(k,"Position")) lua_pushvector(L, c->p[0], c->p[1], c->p[2]);
    else if (!strcmp(k,"X")) lua_pushnumber(L, c->p[0]);
    else if (!strcmp(k,"Y")) lua_pushnumber(L, c->p[1]);
    else if (!strcmp(k,"Z")) lua_pushnumber(L, c->p[2]);
    else if (!strcmp(k,"LookVector")) lua_pushvector(L, -r[2], -r[5], -r[8]);
    else if (!strcmp(k,"RightVector") || !strcmp(k,"XVector")) lua_pushvector(L, r[0], r[3], r[6]);
    else if (!strcmp(k,"UpVector") || !strcmp(k,"YVector")) lua_pushvector(L, r[1], r[4], r[7]);
    else if (!strcmp(k,"ZVector")) lua_pushvector(L, r[2], r[5], r[8]);
    else if (!strcmp(k,"Rotation")) { CF t = *c; t.p[0]=t.p[1]=t.p[2]=0; *newCF(L) = t; }
    else { lua_getref(L, cfMethods); lua_pushvalue(L,2); lua_rawget(L,-2); if (lua_isnil(L,-1)) luaL_error(L, "%s is not a valid member of CFrame", k); }
    return 1;
}
static int cf_inverse(lua_State* L) { CF t = inv(*checkCF(L,1)); *newCF(L) = t; return 1; }
static int cf_toObj(lua_State* L) { CF a = inv(*checkCF(L,1)), b = *checkCF(L,2), o; mul(a,b,o); *newCF(L) = o; return 1; }
static int cf_p2w(lua_State* L) { CF* a = checkCF(L,1); float o[3]; rot(*a, vec(L,2), o); lua_pushvector(L, o[0]+a->p[0], o[1]+a->p[1], o[2]+a->p[2]); return 1; }
static int cf_v2w(lua_State* L) { CF* a = checkCF(L,1); float o[3]; rot(*a, vec(L,2), o); lua_pushvector(L, o[0], o[1], o[2]); return 1; }
static int cf_p2o(lua_State* L) { CF* a = checkCF(L,1); const float* v = vec(L,2); float d[3]={v[0]-a->p[0],v[1]-a->p[1],v[2]-a->p[2]}, o[3]; CF t = inv(*a); rot(t,d,o); lua_pushvector(L,o[0],o[1],o[2]); return 1; }
static int cf_v2o(lua_State* L) { CF t = inv(*checkCF(L,1)); float o[3]; rot(t,vec(L,2),o); lua_pushvector(L,o[0],o[1],o[2]); return 1; }
static int cf_comp(lua_State* L) { CF* c = checkCF(L,1); for (float f : c->p) lua_pushnumber(L,f); for (float f : c->r) lua_pushnumber(L,f); return 12; }
static int cf_toYXZ(lua_State* L) { const float* r = checkCF(L,1)->r; lua_pushnumber(L, asin(std::max(-1.f,std::min(1.f,-r[5])))); lua_pushnumber(L, atan2(r[2],r[8])); lua_pushnumber(L, atan2(r[3],r[4])); return 3; }
static int cf_toXYZ(lua_State* L) { const float* r = checkCF(L,1)->r; lua_pushnumber(L, atan2(-r[5],r[8])); lua_pushnumber(L, asin(std::max(-1.f,std::min(1.f,r[2])))); lua_pushnumber(L, atan2(-r[1],r[0])); return 3; }
static int cf_lerp(lua_State* L) {
    CF *a = checkCF(L,1), *b = checkCF(L,2); double k = luaL_checknumber(L,3), p[4], q[4], o[4];
    toQuat(*a,p); toQuat(*b,q);
    double d = p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3];
    if (d < 0) { d = -d; for (double& v : q) v = -v; }
    double w1 = 1-k, w2 = k;
    if (d < 0.9995) { double t = acos(std::min(1.0,d)), s = sin(t); w1 = sin((1-k)*t)/s; w2 = sin(k*t)/s; }
    for (int i=0;i<4;i++) o[i] = p[i]*w1+q[i]*w2;
    CF t; fromQuat(o,t); for (int i=0;i<3;i++) t.p[i] = a->p[i]+(b->p[i]-a->p[i])*(float)k;
    *newCF(L) = t; return 1;
}

static int v_new(lua_State* L) { lua_pushvector(L, (float)luaL_optnumber(L,1,0), (float)luaL_optnumber(L,2,0), (float)luaL_optnumber(L,3,0)); return 1; }
static int v_index(lua_State* L) {
    const float* v = vec(L,1); const char* k = luaL_checkstring(L,2);
    if (k[0] >= 'X' && k[0] <= 'Z' && !k[1]) lua_pushnumber(L, v[k[0]-'X']); // v[ось]: имя в переменной
    else if (!strcmp(k,"Magnitude")) lua_pushnumber(L, sqrtf(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]));
    else if (!strcmp(k,"Unit")) { float m = sqrtf(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]); lua_pushvector(L, v[0]/m, v[1]/m, v[2]/m); }
    else { lua_getref(L, vecMethods); lua_pushvalue(L,2); lua_rawget(L,-2); if (lua_isnil(L,-1)) luaL_error(L, "%s is not a valid member of Vector3", k); }
    return 1;
}
static int v_dot(lua_State* L) { const float *a=vec(L,1),*b=vec(L,2); lua_pushnumber(L, a[0]*b[0]+a[1]*b[1]+a[2]*b[2]); return 1; }
static int v_cross(lua_State* L) { float o[3]; cross(vec(L,1),vec(L,2),o); lua_pushvector(L,o[0],o[1],o[2]); return 1; }
static int v_lerp(lua_State* L) { const float *a=vec(L,1),*b=vec(L,2); float k=(float)luaL_checknumber(L,3); lua_pushvector(L,a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k); return 1; }
static int v_abs(lua_State* L) { const float* a=vec(L,1); lua_pushvector(L,fabsf(a[0]),fabsf(a[1]),fabsf(a[2])); return 1; }
static int v_max(lua_State* L) { const float *a=vec(L,1),*b=vec(L,2); lua_pushvector(L,fmaxf(a[0],b[0]),fmaxf(a[1],b[1]),fmaxf(a[2],b[2])); return 1; }
static int v_min(lua_State* L) { const float *a=vec(L,1),*b=vec(L,2); lua_pushvector(L,fminf(a[0],b[0]),fminf(a[1],b[1]),fminf(a[2],b[2])); return 1; }

// Система
static int box(lua_State* L) { luaL_checktype(L,1,LUA_TTABLE); lua_newuserdata(L,1); lua_pushvalue(L,1); lua_setmetatable(L,-2); return 1; }
static int readFile(lua_State* L) { std::ifstream f(luaL_checkstring(L,1), std::ios::binary); if (!f) luaL_error(L, "нет файла %s", lua_tostring(L,1)); std::stringstream s; s << f.rdbuf(); std::string t = s.str(); lua_pushlstring(L, t.data(), t.size()); return 1; }
static int writeFile(lua_State* L) { size_t n; const char* d = luaL_checklstring(L,2,&n); std::ofstream f(luaL_checkstring(L,1), std::ios::binary); f.write(d,n); return 0; }
static int readDir(lua_State* L) { std::vector<std::string> v; if (DIR* d = opendir(luaL_checkstring(L,1))) { while (dirent* e = readdir(d)) if (e->d_name[0] != '.') v.push_back(e->d_name); closedir(d); } std::sort(v.begin(), v.end()); lua_newtable(L); int i = 0; for (auto& s : v) { lua_pushlstring(L, s.data(), s.size()); lua_rawseti(L,-2,++i); } return 1; }
static int isDir(lua_State* L) { struct stat s; lua_pushboolean(L, stat(luaL_checkstring(L,1), &s) == 0 && S_ISDIR(s.st_mode)); return 1; }
static int isFile(lua_State* L) { struct stat s; lua_pushboolean(L, stat(luaL_checkstring(L,1), &s) == 0 && S_ISREG(s.st_mode)); return 1; }
static int writeDir(lua_State* L) { mkdir(luaL_checkstring(L,1), 0777); return 0; }
static int quit(lua_State* L) { fflush(stdout); _Exit((int)luaL_optnumber(L,1,0)); }
static int load(lua_State* L) { // текст, имя, окружение
    size_t n, m; const char* s = luaL_checklstring(L,1,&n); std::string name = std::string("=") + luaL_checkstring(L,2);
    static const char* off[] = {"typeof", nullptr}; // симулятор подменяет typeof своим
    lua_CompileOptions o{}; o.optimizationLevel = 1; o.debugLevel = 1; o.disabledBuiltins = off;
    char* b = luau_compile(s, n, &o, &m);
    luaL_checktype(L,3,LUA_TTABLE); lua_setsafeenv(L,3,false); // иначе os.clock берётся настоящий, мимо подмены
    int r = luau_load(L, name.c_str(), b, m, 3); free(b);
    if (r) lua_error(L);
    return 1;
}

static void put(lua_State* L, const char* n, lua_CFunction f) { lua_pushcfunction(L, f, n); lua_setfield(L, -2, n); }

int main(int argc, char** argv) {
    lua_State* L = luaL_newstate(); luaL_openlibs(L);
    lua_newtable(L); // CFrame
    put(L,"__index",cf_index); put(L,"__mul",cf_mul); put(L,"__add",cf_add); put(L,"__sub",cf_sub); put(L,"__eq",cf_eq); put(L,"__tostring",cf_str);
    lua_pushstring(L,"CFrame"); lua_setfield(L,-2,"__type");
    cfMt = lua_ref(L,-1); lua_pop(L,1);
    lua_newtable(L);
    put(L,"Inverse",cf_inverse); put(L,"ToObjectSpace",cf_toObj); put(L,"ToWorldSpace",cf_mul); put(L,"PointToWorldSpace",cf_p2w); put(L,"PointToObjectSpace",cf_p2o);
    put(L,"VectorToWorldSpace",cf_v2w); put(L,"VectorToObjectSpace",cf_v2o); put(L,"GetComponents",cf_comp); put(L,"components",cf_comp); put(L,"Lerp",cf_lerp);
    put(L,"ToOrientation",cf_toYXZ); put(L,"ToEulerAnglesYXZ",cf_toYXZ); put(L,"ToEulerAnglesXYZ",cf_toXYZ);
    cfMethods = lua_ref(L,-1); lua_pop(L,1);
    lua_newtable(L);
    put(L,"Dot",v_dot); put(L,"Cross",v_cross); put(L,"Lerp",v_lerp); put(L,"Abs",v_abs); put(L,"Max",v_max); put(L,"Min",v_min);
    vecMethods = lua_ref(L,-1); lua_pop(L,1);
    lua_pushvector(L,0,0,0); lua_newtable(L); put(L,"__index",v_index); lua_pushstring(L,"Vector3"); lua_setfield(L,-2,"__type"); lua_setmetatable(L,-2); lua_pop(L,1);
    lua_newtable(L); // host
    put(L,"box",box); put(L,"readFile",readFile); put(L,"writeFile",writeFile); put(L,"readDir",readDir); put(L,"isDir",isDir); put(L,"isFile",isFile); put(L,"writeDir",writeDir); put(L,"exit",quit); put(L,"load",load);
    put(L,"vector",v_new); put(L,"cfNew",cf_new); put(L,"cfAngles",cf_angles); put(L,"cfOrient",cf_yxz); put(L,"cfLook",cf_look); put(L,"cfAxis",cf_axis); put(L,"cfMatrix",cf_matrix);
    lua_newtable(L); for (int i = 2; i < argc; i++) { lua_pushstring(L, argv[i]); lua_rawseti(L,-2,i-1); } lua_setfield(L,-2,"args");
    lua_pushstring(L, argv[1]); lua_setfield(L,-2,"dir");
    lua_setglobal(L,"host");
    lua_State* T = lua_newthread(L);
    lua_pushcfunction(T, load, "load");
    std::ifstream f(std::string(argv[1]) + "/lune.luau"); std::stringstream s; s << f.rdbuf();
    std::string t = s.str(); lua_pushlstring(T,t.data(),t.size()); lua_pushstring(T,"lune"); lua_pushvalue(T, LUA_GLOBALSINDEX);
    int r = lua_pcall(T,3,1,0);
    if (!r) r = lua_resume(T,nullptr,0);
    if (r) { fflush(stdout); fprintf(stderr, "%s\n%s\n", lua_tostring(T,-1), lua_debugtrace(T)); return 1; }
    fflush(stdout); return 0;
}
