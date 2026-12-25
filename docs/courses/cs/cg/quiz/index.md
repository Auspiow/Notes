# Quiz (C++)

**姓名** \_________\_   **学号** \_________\_   **班级** \_________\_

## 作答说明

* 本卷共 **25 题**，Project 1 共 13 题，Project 2 共 12 题。
* 每题从 A、B、C、D 中**选出所有正确选项**。正确答案可能只有一项，也可能有多项。
* 请在 **答题纸** 上按题号圈选。只考 CPU 实现，各题独立，无须运行程序。
* 代码省略无关声明和辅助函数。`___` 表示待补内容。涉及修改输入或条件的选项，均从该题的原始条件重新开始判断。
* `Vec2`、`Vec3`、`Vec4` 为向量，`Mat4` 为四阶矩阵。`dot` 为点积，`cross` 为叉积，`unit` 将非零向量归一化，`mix(a,b,t)=(1-t)a+tb`。
* 数组下标从 0 开始。`std::array<T,N>` 是定长数组，`std::vector<T>` 是动态数组。`T&` 引用原对象，`const T&` 通过只读引用访问原对象。判断公式时忽略浮点舍入误差，无需代入数值手算。

---

## Project 1 软件光栅化

### 程序整体流程

#### P1-01 从三维场景到屏幕画面

运行 Project 1 时，窗口中可以看到一个不断旋转的头盔。下面用简化的 C++ 代码表示程序从加载场景到显示画面的过程。

```cpp
RasterScene scene(getAssetPath("models/DamagedHelmet.gltf"));
CpuRenderer renderer(1280, 720);

while (running()) {
    FrameState frame = makeFrameState(elapsedTime(), camera, light);
    drawScene(renderer, scene, frame);
    display(renderer.outputTexture());
}
```

**关于程序的输入、处理过程和输出，以下陈述正确的是（ ）**

* A. 渲染一帧需要场景中的网格和材质，以及当前帧的模型变换、相机和光源参数。
* B. 程序从相机向每个像素对应的方向发射光线，通过光线与场景求交确定可见表面。
* C. 程序将三角形投影到屏幕上，判断它们覆盖哪些像素，并通过深度测试处理遮挡。
* D. 每帧交给显示程序的是一张分辨率为 $1280 \times 720$ 的二维彩色图像。

---

### 场景数据结构

#### P1-02 绘制项 DrawItem

下面给出 `DrawItem` 的定义和 `Renderer` 类中 `render` 函数的原型。

```cpp
struct DrawItem {
    const Mesh* mesh;
    const PbrMaterial* material;
    Mat4 meshToScene;
};

class Renderer {
public:
    virtual void render(DrawItem const& drawItem, FrameState const& frame) = 0;
};
```

**关于 `DrawItem`，以下陈述正确的是（ ）**

* A. `DrawItem` 是向渲染器提交绘制对象的最小单位。
* B. `mesh` 指向的 `Mesh` 保存顶点数组和索引数组，每组三个索引指定一个三角形的三个顶点。
* C. `material` 指向一个材质数组，其中每个元素对应网格中的一个三角形。
* D. 两个 `DrawItem` 可以引用同一个 `Mesh`，并使用不同的 `meshToScene` 将它放在场景中的不同位置。

#### P1-03 网格 Mesh

`DrawItem` 的 `mesh` 成员指向一个 `Mesh` 对象。下面给出 `Vertex` 和 `Mesh` 的简化定义。

```cpp
struct Vertex {
    Vec3 position;
    Vec3 normal;
    Vec2 uv;
};

struct Mesh {
    std::vector<Vertex> m_vertices;
    std::vector<std::uint32_t> m_indices;
};
```

**关于 `Mesh`，以下陈述正确的是（ ）**

* A. `m_vertices` 中的顶点位置和法线都在网格局部空间中表示。
* B. `m_indices` 中的索引只用于查找顶点位置，法线和 UV 各有独立的索引数组。
* C. 要组成完整的三角形，`m_vertices` 的元素个数必须是 3 的倍数。
* D. 在 `Mesh` 内部，令 `i` 依次取 0、1、2，表达式 `m_vertices[m_indices[i]]` 可依次取得第一个三角形的三个顶点。

---

### 顶点变换

`transformVertices` 读取 `Mesh` 中的顶点和本帧的变换参数，为每个输入顶点生成一个 `ClipVertex`，供后续裁剪使用。`ClipVertex` 的定义见下一节。

#### P1-04 模型矩阵（Model Matrix）

设某个绘制对象的模型矩阵为 `M`。`T`、`R`、`S` 分别表示平移、绕原点旋转和以原点为中心的缩放，且各轴缩放系数均非零。`vertex.position` 是顶点在网格局部空间中的位置。

```cpp
const Mat4 M = T * R * S;
const Vec4 p(vertex.position, 1.0f);
const Vec4 q = M * p;
```

**关于模型矩阵 `M`，以下陈述正确的是（ ）**

* A. `q` 是该顶点在世界空间中的齐次坐标。
* B. 顶点依次经历平移、旋转和缩放。
* C. 经过上述变换后，`q` 的第四个分量 `q[3]`（即 `q.w`）仍为 `1.0f`。
* D. 对任意满足题设的 `T`、`R`、`S`，都有 $M^{-1} = T^{-1} R^{-1} S^{-1}$。

#### P1-05 观察矩阵（View Matrix）

设 `worldPosition` 是顶点在世界空间中的位置。下面的代码使用相机的观察矩阵 `V` 对该顶点进行变换。

```cpp
const Mat4 V = camera.getViewMatrix();
const Vec4 p(worldPosition, 1.0f);
const Vec4 q = V * p;
```

**关于观察矩阵 `V`，以下陈述正确的是（ ）**

* A. `V` 将观察空间中的点变换到世界空间。
* B. 相机自身的位置经 `V` 变换后位于观察空间的原点。
* C. 观察矩阵 `V` 仅由相机的位置决定。
* D. 经过上述变换后，`q` 的第四个分量 `q[3]`（即 `q.w`）仍为 `1.0f`。

#### P1-06 投影矩阵（Projection Matrix）

设 `viewPosition` 是顶点在观察空间中的位置。下面的代码使用透视相机 `camera` 的投影矩阵 `P` 对该顶点进行变换。

```cpp
const Mat4 P = camera.getProjectionMatrix();
const Vec4 p(viewPosition, 1.0f);
const Vec4 q = P * p;
```

**关于投影矩阵 `P`，以下陈述正确的是（ ）**

* A. `q` 是该顶点在裁剪空间中的齐次坐标。
* B. 执行矩阵乘法 `P * p` 时会自动完成透视除法。
* C. `P` 由垂直视场角、画面宽高比、近裁剪面距离和远裁剪面距离共同决定。
* D. 对任意顶点，经过上述变换后，`q` 的第四个分量 `q[3]`（即 `q.w`）仍为 `1.0f`。

---

### 视锥体裁剪

`buildScreenTriangles` 按索引读取三个 `ClipVertex`，裁剪掉三角形位于视锥体外的部分。裁剪结果以有序顶点序列保存，供后续组装三角形。本节两题共用下面的顶点定义。

```cpp
struct ClipVertex {
    Vec4 clip;          // 四维齐次裁剪坐标 (x, y, z, w)
    Vec3 worldPosition; // 世界空间中的位置
    Vec3 normal;        // 世界空间中的法线
    Vec2 uv;            // 纹理坐标
};
```

设当前裁剪平面的方程为 $ax + by + cz + dw = 0$。程序将方程的四个系数按顺序存入 `plane`，用点积判断顶点 `v` 位于平面的哪一侧。

```cpp
const Vec4 plane{a, b, c, d};
const float s = dot(plane, v.clip); // a*x + b*y + c*z + d*w
```

裁剪时保留满足 `s >= 0` 的部分。其中，`s == 0` 表示顶点恰好位于裁剪平面上。

#### P1-07 Sutherland-Hodgman 多边形裁剪算法

下面是 `buildScreenTriangles` 裁剪三角形 ABC 的简化代码。`planes` 存放视锥体的左、右、下、上、近、远六个裁剪平面，`count` 表示 `polygon` 中的有效顶点数。

```cpp
using Polygon = std::array<ClipVertex, 9>;
void clipAgainst(Polygon& polygon, std::size_t& count, const Vec4& plane);

Polygon polygon{A, B, C};
std::size_t count = 3;
for (const Vec4& plane : planes) clipAgainst(polygon, count, plane);
```

**关于 Sutherland-Hodgman 算法，以下陈述正确的是（ ）**

* A. 本项目在归一化设备坐标系（NDC）下执行 Sutherland-Hodgman 裁剪算法。
* B. 只要 A、B、C 三个顶点都在视锥体外，就可以直接丢弃整个三角形。
* C. 每轮用一个平面裁剪当前多边形，输出的有序顶点序列作为下一轮的输入。
* D. 用六个平面依次裁剪一个三角形，再将结果按三角扇拆分，最多可以得到 7 个三角形。

#### P1-08 裁剪产生的新顶点

A、B 位于裁剪平面的两侧，边 AB 与该平面相交于 I。`t` 表示交点 I 沿 A 到 B 方向的插值参数。下面是生成新顶点 I 的部分代码。

```cpp
const float sa = dot(plane, A.clip);
const float sb = dot(plane, B.clip);
const float t = sa / (sa - sb);

ClipVertex I;
I.clip = mix(A.clip, B.clip, t);
// I.worldPosition = ???;
// I.normal        = ???;
// I.uv            = ???;
```

**要计算注释中列出的三个顶点属性，以下做法正确的是（ ）**

* A. 用同一个 `t` 插值 A、B 的世界位置，写入 `I.worldPosition`。
* B. 直接复制内侧端点的 UV，避免裁剪改变纹理坐标。
* C. 用 `mix(A.uv, B.uv, t)` 生成交点的 UV。
* D. 每轮裁剪都要把插值法线归一化后再传给下一轮。

---

### 从裁剪空间到屏幕空间

裁剪完成后，`buildScreenTriangles` 对保留的顶点执行透视除法和视口变换，组装 `ScreenTriangle` 数组并交给 `rasterizeTriangles`。每个 `ScreenTriangle` 包含三个 `ScreenVertex`，其中 `screenAndInvW` 的前两个分量保存顶点的屏幕坐标。

```cpp
struct ScreenVertex {
    Vec4 screenAndInvW;
    Vec3 worldPosition, normal;
    Vec2 uv;
};

struct ScreenTriangle {
    ScreenVertex vertices[3];
    Vec3 tangent, bitangent;
};
```

#### P1-09 从裁剪空间到归一化设备坐标（Clip → NDC）

`v.clip` 是顶点的齐次裁剪坐标 `(x, y, z, w)`，其中 `w` 非零。`Vec3(v.clip)` 取出前三个分量。

```cpp
const Vec3 ndc = ___;
```

**要通过透视除法得到归一化设备坐标，空格处应填入哪个表达式？**

* A. `Vec3(v.clip)`
* B. `Vec3(v.clip) * v.clip.w`
* C. `Vec3(v.clip) / v.clip.z`
* D. `Vec3(v.clip) / v.clip.w`

#### P1-10 从归一化设备坐标到屏幕空间（NDC → Screen）

`ndc` 是裁剪后顶点的归一化设备坐标。`W` 和 `H` 分别表示画面的像素宽度和高度。下面的代码将顶点映射到整个画面。

```cpp
const float screenX = (ndc.x * 0.5f + 0.5f) * W;
const float screenY = (ndc.y * 0.5f + 0.5f) * H;
```

**关于上述视口变换，以下陈述正确的是（ ）**

* A. 变换前，`ndc.x` 和 `ndc.y` 的取值范围都是 `[0, 1]`。
* B. 当 `ndc.x` 和 `ndc.y` 都为零时，顶点映射到画面中心。
* C. 变换后的 `screenX` 和 `screenY` 以像素为单位。
* D. 变换后的 `screenX` 和 `screenY` 一定是整数。

---

### 光栅化：覆盖、深度与属性插值

`rasterizeTriangles` 读取上一阶段生成的 `ScreenTriangle` 数组，在三角形的屏幕包围盒内遍历候选像素。本项目以像素中心为采样点，对于像素 `(x, y)`，采样点的屏幕坐标为 `(x + 0.5, y + 0.5)`。

覆盖测试判断采样点是否位于三角形内，深度测试决定当前表面在该处是否可见。通过测试后，程序插值顶点属性，供给定的颜色函数使用，并更新该像素的深度值 `depthBuffer[i]` 和颜色值 `colorBuffer[i]`。其中，`i` 是该像素在缓冲区中的下标。

#### P1-11 重心坐标的性质与区域判断

顶点 A、B、C 按逆时针排列，屏幕坐标为 `a`、`b`、`c`。点 P 的坐标为 `p`，以下代码计算它对应三个顶点的重心权重 `wA`、`wB`、`wC`。`glm::cross` 计算二维叉积。

```cpp
float const area = glm::cross(b - a, c - a);
float const wA = glm::cross(c - b, p - b) / area;
float const wB = glm::cross(a - c, p - c) / area;
float const wC = glm::cross(b - a, p - a) / area;
```

图中实线为三角形的边，虚线为延长线。三条直线分出 I\~VII 七个区域，区域内的点不包括边界。

> *\[图：三角形 ABC 及其三条边的延长线划分出的 I\~VII 七个区域示意图。其中 I 为三角形内部；II 位于边 BC 外侧；III 位于边 CA 外侧；IV 位于边 AB 外侧；V 位于顶点 A 外侧对顶区域；VI 位于顶点 B 外侧对顶区域；VII 位于顶点 C 外侧对顶区域。\]*

**结合代码和区域图，以下关于重心坐标的陈述正确的是（ ）**

* A. 无论 P 位于图中哪个区域，都有 `wA + wB + wC = 1`。
* B. P 位于区域 I 时，`wA > 0, wB > 0, wC > 0`。
* C. P 位于区域 II 时，`wA < 0, wB > 0, wC > 0`。
* D. P 位于区域 VII 时，`wA > 0, wB > 0, wC < 0`。

#### P1-12 深度测试

当前样本已通过覆盖测试，`depth` 为它的窗口深度，`depthBuffer[i]` 保存该像素已有的深度。深度越小，表面越靠近相机。本项目只在新样本更近时更新像素的颜色和深度。

```cpp
if (___) {
    depthBuffer[i] = depth;
    colorBuffer[i] = color;
}
```

**空格处应填入哪个条件？**

* A. `depth < depthBuffer[i]`
* B. `depth > depthBuffer[i]`
* C. `depth <= depthBuffer[i]`
* D. `depth >= depthBuffer[i]`

#### P1-13 从顶点属性到像素属性

`weights` 是某个可见样本的透视校正权重，三项之和为 1。`tri` 是当前三角形。下面的代码对每个通过深度测试的样本执行一次。

```cpp
Vec3 position{0.0f}, normal{0.0f};
Vec2 uv{0.0f};
for (int i = 0; i < 3; ++i) {
    const ScreenVertex& v = tri.vertices[i];
    position += weights[i] * v.worldPosition;
    normal   += weights[i] * v.normal;
    uv       += weights[i] * v.uv;
}
```

**关于插值产生的数据，以下陈述正确的是（ ）**

* A. `position` 表示该样本对应的世界空间位置。
* B. 三个顶点法线都是单位向量时，插值得到的 `normal` 一定也是单位向量。
* C. 如果三个角点的 UV 完全相同，改变采样位置不会改变插值结果中的 UV。
* D. 处理下一个像素时，要先将本次结果写回 `tri.vertices` 供下一次插值。

---

## Project 2 光线追踪

光线为 $R(t) = O + tD$，其中 $O$ 是起点，$D$ 是单位方向向量。有效图元交点须满足 `epsilon < t < ray.tMax`。`epsilon` 是很小的正数，`MAX` 表示最大有限浮点数。`had(a,b)` 表示两个 RGB 向量逐分量相乘。

### 光线追踪的基本原理

#### P2-01 为什么需要光线追踪

光栅化已经能够将三维场景渲染成二维图像。

**为什么还需要光线追踪？以下陈述正确的是（ ）**

* A. 沿反射和折射后的方向继续追踪光线，便于确定镜面或透明物体中看到的内容。
* B. 随机采样表面间多次散射的光线路径，可以估计物体之间的间接光照。
* C. 光栅化完全无法生成阴影、反射或折射效果。
* D. 光线追踪比光栅化更快。

#### P2-02 渲染方程及各项的意义

只考虑表面反射时，渲染方程可写为

$$
L_o(x, \omega_o) = L_e(x, \omega_o) + \int_{\Omega^+} f_r(x, \omega_i, \omega_o) \, L_i(x, \omega_i) \, (n \cdot \omega_i) \, \mathrm{d}\omega_i.
$$

其中，$x$ 是表面点，$n$ 是该点的单位法线。$\omega_i$ 指向入射光的来源，$\omega_o$ 表示出射方向，二者都是单位向量。

下图为方向半球的截面示意，$\theta_i$ 是法线 $n$ 与入射方向 $\omega_i$ 的夹角。

> *\[图：方向半球 $\Omega^+$ 的截面示意图，标注了表面点 $x$、法线 $n$、入射光来源方向 $\omega_i$、出射方向 $\omega_o$ 以及夹角 $\theta_i$。\]*

**关于方程中各项的意义，以下陈述正确的是（ ）**

* A. $L_o$ 表示从点 $x$ 沿 $\omega_o$ 方向离开表面的辐亮度。
* B. $L_e$ 表示表面自身发出的辐亮度。表面不发光时，该项为零。
* C. $f_r$ 表示入射辐亮度，$L_i$ 表示材质的双向反射分布函数（BRDF）。
* D. 积分对法线一侧的半球方向 $\Omega^+$ 累加反射贡献，$n \cdot \omega_i$ 是入射方向与法线夹角的余弦。

---

### 相机光线

#### P2-03 相机光线的起点与方向

相机光线由像素采样位置和相机矩阵确定。`cameraDirection` 是通过 `rasterToCamera` 得到的相机空间方向，`cameraToWorld` 将相机空间变换到世界空间。

```cpp
Vec4 const o{0.0f, 0.0f, 0.0f, ___};
Vec4 const d(cameraDirection, ___);
Vec3 const origin = Vec3(cameraToWorld * o);
Vec3 const direction = unit(Vec3(cameraToWorld * d));
Ray const primary{origin, direction, MAX};
```

**相机只平移时，光线起点应随相机移动，方向应保持不变。两处空格应依次填入什么？**

* A. `0.0f`、`0.0f`
* B. `1.0f`、`0.0f`
* C. `0.0f`、`1.0f`
* D. `1.0f`、`1.0f`

---

### BVH 数据结构与遍历

场景中可能包含大量球体和三角形。如果每条光线都与所有图元逐一求交，计算开销会很大。

**BVH（Bounding Volume Hierarchy，包围体层次结构）** 是一种加速空间查询的数据结构。它将图元逐层分组，组织成一棵树。每个节点用一个简单的包围体覆盖对应分组中的全部几何。本项目使用轴对齐包围盒（AABB），叶节点关联实际图元。

#### P2-04 BVH 的数据结构

本项目用 `std::vector<BVHNode> nodes` 保存 BVH 的全部节点，根节点下标为 0。`bounds` 是轴对齐包围盒，场景图元数组 `primitives` 已按叶节点分组重排。

```cpp
struct BVHNode {
    AABB bounds;
    int first, second;

    bool isLeaf() const { return second < 0; }
};
```

**关于节点中保存的数据，以下陈述正确的是（ ）**

* A. BVH 是一棵八叉树。
* B. `bounds` 只需包住子树中各图元的中心点。
* C. 对于内部节点，`first` 和 `second` 分别是左右子节点在 `nodes` 中的下标。
* D. 对于叶节点，`first` 是其图元在 `primitives` 中的起始下标，`second` 为图元数量。

#### P2-05 基于 BVH 的光线求交

`first`、`second` 沿用上一题的节点定义。以下代码简化自 CPU 的 `intersect` 函数，目标是找到最近交点。`intersectPrimitive` 仅在发现更近的有效交点时更新 `ray.tMax` 和 `hit`。假设 BVH 非空且栈容量足够。

```cpp
// ray 提供输入光线，命中时 tMax 更新为最近距离。
// hit 在命中时写入世界空间交点、法线和材质索引。
// 返回 true 表示命中，false 表示未命中。
bool CpuRayTracer::intersect(Ray& ray, Hit& hit) const {
    std::vector<BVHNode> const& nodes = m_scene->nodes();
    std::vector<Primitive> const& primitives = m_scene->primitives();
    std::array<int, 64> stack;
    std::size_t stackSize = 0;
    int nodeIndex = 0;
    bool found = false;
    while (true) {
        BVHNode const& node = nodes[nodeIndex];
        if (intersectAABB(ray, node.bounds)) {
            if (node.isLeaf()) {
                for (int i = 0; i < -node.second; ++i)
                    found |= intersectPrimitive(ray, primitives[node.first + i], hit);
            } else {
                stack[stackSize++] = node.second;
                nodeIndex = node.first;
                continue;
            }
        }
        if (stackSize == 0) break;
        nodeIndex = stack[--stackSize];
    }
    return found;
}
```

**关于这段遍历代码，以下陈述正确的是（ ）**

* A. 这段代码采用广度优先遍历 (BFS)。
* B. 栈保存待访问节点的下标，按后进先出的顺序取出。
* C. 叶节点中第一次命中某个图元后，就可以结束整个遍历并保证得到最近交点。
* D. 光线未命中节点包围盒时，可以跳过该节点的子树，再从栈中取出待访问节点。

---

### 几何求交

#### P2-06 光线与球体求交

设球心为 $C$、半径为 $r$，光线为 $R(t) = O + tD$。求交需要解方程

$$
(O + tD - C) \cdot (O + tD - C) = r^2.
$$

若有两个实根，将它们从小到大记为 $t_0$、$t_1$。

**关于球体求交，以下陈述正确的是（ ）**

* A. 二次方程的判别式小于零时，光线与球面没有实交点。
* B. 只要存在实根，就应该始终选择较小根，不必检查光线范围。
* C. 光线从球体内部出发时，较小根可能在起点后方，较大根可对应离开球体的交点。
* D. 若两个根都为负数，仍应选取较大的根作为有效交点。

#### P2-07 光线与三角形求交

设非退化三角形的顶点为 $A$、$B$、$C$。求交算法寻找参数 $t$ 和重心权重，使

$$
O + tD = \alpha A + \beta B + \gamma C, \qquad \alpha + \beta + \gamma = 1.
$$

**关于三角形求交，以下陈述正确的是（ ）**

* A. 光线只要与三角形所在平面相交，就一定命中三角形。
* B. 交点位于三角形内部或边界上时，三个重心权重均非负。
* C. 求得重心权重后，就不必再检查 $t$ 是否位于光线的有效区间内。
* D. 光线平行于三角形所在平面，且起点不在该平面上时，不会命中三角形。

---

### 材质散射

#### P2-08 Lambertian 漫反射材质

Lambertian 材质描述理想漫反射表面，$\rho$ 表示反照率。以下是项目中生成漫反射方向的部分代码，`n` 为世界空间单位法线。`createLocalCoord(n)` 构造以 `n` 为局部正 Z 轴的坐标系。

```cpp
LocalCoord const basis = createLocalCoord(n);
Vec3 const local = cosineWeightedSampleHemisphere(randomVec2(rngState));
ray.direction = unit(toWorld(basis, local));
```

**关于 Lambertian 材质，以下陈述正确的是（ ）**

* A. 固定反照率时，其 BRDF 为 $f_r = \rho / \pi$，不随入射方向和出射方向变化。
* B. 反射光线只能沿与入射方向关于法线对称的镜面方向传播。
* C. 本项目用 Monte Carlo 采样估计漫反射涉及的半球方向积分。
* D. 表面法线改变时，散射半球也应随之旋转，始终以当前法线为轴。

#### P2-09 金属材质

`n` 是表面单位法线，`R` 是理想镜面反射方向，`fuzz` 控制反射的模糊程度。

```cpp
LocalCoord const basis = createLocalCoord(R);
Vec3 const localDirection = cosineWeightedSampleHemisphere(randomVec2(rngState));
Vec3 const offset = toWorld(basis, localDirection);
ray.direction = unit(R + material.fuzz * offset);
return dot(ray.direction, n) > 0.0f;
```

**以下陈述正确的是（ ）**

* A. 扰动 `offset` 以法线 `n` 为轴生成。
* B. `fuzz` 为零时，产生理想镜面反射。
* C. `fuzz` 越大，反射方向越集中。
* D. 出射方向指向表面下方时，该次散射无效。

#### P2-10 电介质材质

`d` 是单位入射方向，`n` 是介质的单位外法线。`ior` 为材质相对空气的折射率。`refract` 在全内反射时返回零向量，`fresnel` 是已计算的反射概率。

```cpp
bool const leaving = dot(d, n) > 0.0f;
Vec3 const F = leaving ? -n : n;
float const eta = leaving ? ior : 1.0f / ior;
Vec3 const transmitted = refract(d, F, eta);
bool const reflectRay =
    dot(transmitted, transmitted) == 0.0f || fresnel > randomFloat(rngState);
```

**关于电介质散射，以下陈述正确的是（ ）**

* A. 光线从空气以 $45^\circ$ 的入射角射入玻璃（折射率为 $\sqrt{2}$），折射角为 $60^\circ$。
* B. `dot(d, n) > 0` 表示光线从介质内部射向外部。
* C. 即使存在有效的折射方向，程序仍可能按反射概率选择反射。
* D. 发生全内反射时，程序仍可随机选择折射分支。

---

### 路径颜色与渐进采样

#### P2-11 路径权重与环境颜色

`weight` 初始为白色，记录一条路径的 RGB 权重。以下是 `trace` 循环中的逃逸分支与材质权重更新。`m_skybox` 为空时表示没有天空盒。

```cpp
if (!intersect(ray, hit)) {
    Vec3 const env = m_skybox ? m_skybox->sample(ray.direction) : Vec3{0.0f};
    return had(weight, env);
}
Material const& material = m_scene->materials()[hit.materialIndex];
weight = had(weight, material.albedo);
```

**关于路径颜色的计算，以下陈述正确的是（ ）**

* A. 每次命中后，最新材质的反照率会覆盖此前累积的权重。
* B. 多次命中后，`weight` 包含沿途各次材质反照率的逐通道乘积。
* C. 路径逃逸时，应沿最后一段光线的方向查询环境颜色，再与路径权重相乘。
* D. 单次 `trace` 返回的已经是该像素所有历史采样的平均颜色。

#### P2-12 渐进平均与相机重置

`m_average[index]` 保存当前像素的 RGB 均值，`m_completedSamples` 是已完成的全图采样轮数。每轮为各像素生成并追踪一条带随机偏移的相机路径，整轮完成后计数加一。

```cpp
Vec3 const sample = trace(ray, rngState);
Vec3& average = m_average[index];
average += (sample - average) / float(m_completedSamples + 1);
```

**关于累积采样，以下陈述正确的是（ ）**

* A. 更新后的 `average` 是该像素全部已完成样本的算术平均值。
* B. 为准确统计采样数，应该在处理每个像素后都增加 `m_completedSamples`。
* C. 相机朝向改变后，可以直接混合旧均值，继续得到新视角的正确图像。
* D. 在相同视角下，已有样本越多，单个新样本对均值的影响越小。