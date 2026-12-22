# Quiz Prepare

## Project 1: Software Renderer

### 1. 这个实验的目的是什么？需要完成一件什么事？

> [!TIP]
>
> 实现一个基于 CPU 的软件光栅化渲染器（Software Rasterizer），将三维场景中的三角形网格转换成屏幕上的二维像素图像。
>
> 首先将模型顶点变换到裁剪空间，通过裁剪保留视野内的几何，再转换到屏幕空间。接下来判断三角形覆盖哪些像素、哪个表面可见，最后根据插值得到的表面属性和材质信息进行着色。
>
> 最终获得一张由像素颜色组成的图像，而不再只是由顶点和三角形构成的三维模型。

### 2. 这个实验的输入和输出分别是什么？展示并解释各个输入的数据结构及其成员的含义。

> [!TIP]
>
> 核心渲染接口：
>
> ```c++
> void CpuRenderer::render(
>  DrawItem const& drawItem,
>  FrameState const& frame
> );
> ```
>
> #### 输入一：DrawItem
>
> ```c++
> struct DrawItem {
>  Mesh const* mesh;
>  PbrMaterial const* material;
>  glm::mat4 meshToScene;
> };
> ```
>
> | 成员        | 含义                                         |
> | ----------- | -------------------------------------------- |
> | mesh        | 三维网格                                     |
> | material    | PBR 材质（颜色、粗糙度、金属度等参数及纹理） |
> | meshToScene | 网格局部空间到场景空间的变换矩阵             |
>
> Mesh 中最重要的数据为：
>
> ```c++
> std::vector<Vertex> m_vertices;
> std::vector<uint32_t> m_indices;
> ```
>
> 其中 Vertex 为：
>
> ```c++
> struct Vertex {
>  glm::vec3 position;
>  glm::vec3 normal;
>  glm::vec2 uv;
> };
> ```
>
> - position：模型局部空间中的顶点位置。
> - normal：顶点法线。
> - uv：二维纹理坐标。
> - m_indices：顶点索引数组，每三个索引组成一个三角形。
>
> #### 输入二：FrameState
>
> ```c++
> struct FrameState {
>     glm::mat4 model;
>     glm::mat4 view;
>     glm::mat4 projection;
>     glm::vec3 cameraPosition;
>     DirectionalLight directionalLight;
>     glm::uvec2 extent;
> };
> ```
>
> | 成员             | 含义                         |
> | ---------------- | ---------------------------- |
> | model            | 模型到世界空间的变换矩阵     |
> | view             | 世界到相机空间的变换矩阵     |
> | projection       | 相机空间到裁剪空间的投影矩阵 |
> | cameraPosition   | 相机在世界空间中的位置       |
> | directionalLight | 平行光的方向、颜色、强度     |
> | extent           | 帧缓冲区宽高                 |
>
> #### 输出
>
> ```c++
> std::vector<glm::vec4> m_color;
> std::vector<float> m_depthBuffer;
> ```
>
> m_color 保存每个像素的线性 HDR RGBA 颜色，m_depthBuffer 保存每个像素的最近深度。二者长度均为宽×高。render() 返回 void，通过修改缓冲区产生结果。
>
> DrawItem 告诉渲染器「画什么」，FrameState 告诉它「在什么视角、光照与屏幕尺寸下画」。这样，同一个网格可以在不同的相机位置、物体变换和光照条件下重复使用。

### 3. 第一个三角形的第一个顶点和第二个三角形的第一个顶点具体如何表示？

> [!TIP]
>
> ```c++
> mesh.vertices()[mesh.indices()[0]];
> mesh.vertices()[mesh.indices()[3]];
> ```
>
> 第 i 个三角形的第 j 个顶点（从 0 开始）：
>
> ```c++
> mesh.vertices()[mesh.indices()[3 * i + j]];
> ```
>
> 索引数组存的是顶点下标，而不是顶点本身。多个三角形可以共享同一个顶点。

### 4. 回到 CpuRenderer，三个核心函数分别完成了什么工作？

> [!TIP]
>
> 这三个函数构成 CPU 渲染管线，上一阶段的输出正是下一阶段的输入：
>
> ```text
> Mesh + FrameState
>  -> transformVertices()     -> ClipVertex[]
>  -> buildScreenTriangles()  -> ScreenTriangle[]
>  -> rasterizeTriangles()    -> Color Buffer / Depth Buffer
> ```
>
> transformVertices() 首先逐个处理模型顶点，计算裁剪坐标，并保存着色所需的世界位置、法线和 UV。此时还没有组装具体的三角形。
>
> buildScreenTriangles() 根据索引组装三角形，沿六个裁剪面保留可见部分，再经过透视除法、视口变换和背面剔除，得到屏幕空间的三角形。
>
> rasterizeTriangles() 则从三角形转向像素：在包围盒范围内判断哪些像素被覆盖，进行深度测试，最后通过插值和材质着色写入颜色缓冲区。
>
> 简单来说，三个阶段依次处理 **顶点 → 三角形 → 像素**。

### 5. 这三个函数的输入和输出分别是什么？对应的数据结构包含哪些成员？各成员分别代表什么含义？

> [!TIP]
>
> ```c++
> static std::vector<ClipVertex> transformVertices(
>  Mesh const& mesh, FrameState const& frame
> );
> ```
>
> 输出 ClipVertex 数组：
>
> ```c++
> struct ClipVertex {
>  glm::vec4 clip;
>  glm::vec3 worldPosition;
>  glm::vec3 normal;
>  glm::vec2 uv;
> };
> ```
>
> clip 为裁剪空间坐标；worldPosition 和 normal 为世界空间位置和法线；uv 为纹理坐标。
>
> ```c++
> static std::vector<ScreenTriangle> buildScreenTriangles(
>  std::vector<ClipVertex> const& vertices,
>  std::vector<uint32_t> const& indices,
>  glm::uvec2 extent
> );
> ```
>
> 输出 ScreenTriangle 数组：
>
> ```c++
> struct ScreenVertex {
>  glm::vec4 screenAndInvW;
>  glm::vec3 worldPosition;
>  glm::vec3 normal;
>  glm::vec2 uv;
> };
> struct ScreenTriangle {
>  ScreenVertex vertices[3];
>  glm::vec3 tangent;
>  glm::vec3 bitangent;
> };
> ```
>
> screenAndInvW 的 xy 为屏幕坐标，z 为 [0,1] 深度，w 为原裁剪坐标第四分量的倒数 1/w。tangent、bitangent 为切线、副切线。
>
> ```c++
> static void rasterizeTriangles(
>  std::vector<ScreenTriangle> const& triangles,
>  PbrMaterial const& material,
>  FrameState const& frame,
>  glm::uvec2 extent,
>  std::vector<glm::vec4>& colorBuffer,
>  std::vector<float>& depthBuffer
> );
> ```
>
> 输入为屏幕三角形、材质、帧参数、屏幕尺寸，输出通过引用写入颜色和深度缓冲区。
>
> ClipVertex 数组保留了原网格顶点的顺序，因此第二个阶段可以沿用原来的 indices 组装三角形。ScreenTriangle 已经完成了裁剪与屏幕坐标转换，第三个阶段便可以直接处理这些三角形而无需再次读取网格拓扑。

### 6. 逐行解释 transformVertices() 函数中的代码。

> [!TIP]
>
> ```c++
> std::vector<ClipVertex> vertices;
> vertices.reserve(mesh.vertices().size());
> 
> glm::mat3 const normalTransform =
>  glm::transpose(glm::inverse(glm::mat3(frame.model)));
> glm::mat4 const modelViewProjection =
>  frame.projection * frame.view * frame.model;
> 
> for (auto const& vertex : mesh.vertices()) {
>  glm::vec4 const position(vertex.position, 1.0f);
>  glm::vec4 const clip = modelViewProjection * position;
>  glm::vec3 const worldPosition = glm::vec3(frame.model * position);
>  glm::vec3 const worldNormal =
>      glm::normalize(normalTransform * vertex.normal);
>  vertices.push_back({clip, worldPosition, worldNormal, vertex.uv});
> }
> return vertices;
> ```
>
> 整个函数只做顶点级别的工作。它先创建输出数组并预留足够的容量，再提前计算 MVP 和法线变换矩阵。因为同一次绘制中所有顶点使用相同的变换，这两个矩阵只需要计算一次。
>
> 进入循环后，每次取出一个模型局部空间的顶点，将它扩展为 w=1 的齐次坐标，通过 MVP 得到四维裁剪坐标，供之后的裁剪和投影使用。同时还要单独计算世界空间位置，因为后面计算光照时，需要知道表面实际位于哪里，而不只是它在屏幕上的位置。
>
> 法线不能直接使用模型矩阵进行变换：如果模型发生非均匀缩放，直接变换可能破坏法线与表面的垂直关系，因此使用模型矩阵线性部分的逆转置，再将结果归一化。UV 描述表面和纹理之间的对应关系，所以不随几何变换改变。
>
> 最后将裁剪坐标、世界位置、世界法线和 UV 一起保存为 ClipVertex。所有顶点处理完毕后返回整个数组，供下一阶段按照原有索引组装三角形。

### 7. frame.projection * frame.view * frame.model 中的三个矩阵分别由哪些类型的参数决定？

> [!TIP]
>
> | 矩阵 | 决定参数                             |
> | ---- | ------------------------------------ |
> | M    | 物体的平移、旋转、缩放及节点层级变换 |
> | V    | 相机的位置和朝向                     |
> | P    | FOV、宽高比、近裁剪面、远裁剪面      |
>
> 本项目中的 frame.model 已包含场景变换和 drawItem.meshToScene。

### 8. 解释 P 矩阵、V 矩阵、M 矩阵的含义，以及 position 与 MVP 矩阵相乘实现了怎样的坐标转换。

> [!TIP]
>
> M（Model）把物体局部坐标转换到统一的世界坐标系，相当于决定物体摆在哪里、朝向哪里；V（View）再将整个世界转换到以相机为参考的坐标系；P（Projection）将相机空间中的位置变换到齐次裁剪空间，为裁剪和透视投影做准备。
>
> $$
> p_{clip}=PVMp_{local}
> $$
>
> 使用列向量时从右向左执行 M、V、P。结果仍是四维裁剪坐标，还需要经过透视除法和视口变换才能得到最终屏幕坐标。

### 9. MVP * position 的矩阵乘法是否满足交换律和结合律？

> [!TIP]
>
> 满足结合律，不满足一般交换律。可以改变括号位置，但不能改变矩阵顺序。
>
> 使用列向量时依次执行 M、V、P。

### 10. M、V、P 矩阵的维度分别是多少？

> [!TIP]
>
> 都是 4×4 矩阵。顶点的齐次坐标是 4×1 列向量。

### 11. M、V、P 矩阵的第四行分别有什么特点？它们对齐次坐标的第四个分量有什么影响？

> [!TIP]
>
> M、V 的第四行是 (0,0,0,1)，不会改变 w。
>
> 本项目的 OpenGL 右手系透视投影矩阵 P 的第四行是 (0,0,-1,0)，因此 $w_{clip}=-z_{view}$。
>
> 经过 M 和 V 后，原本 w=1 的位置仍然有 w=1；但 P 会让 w 变成与相机空间深度有关的数值。之后用 x、y 除以 w 时，较远物体的投影会变小，这就是产生透视效果的关键。

### 12. 为什么在进行平移、旋转和缩放变换时，齐次坐标的第四个分量始终保持为 1？

> [!TIP]
>
> 因为这些仿射变换矩阵第四行是 (0,0,0,1)，所以 w'=w=1。
>
> 位置向量使用 w=1，方向向量使用 w=0。平移作用于位置，但不影响方向。

### 13. 解释齐次空间裁剪的具体流程和实现原理。

> [!TIP]
>
> 使用 Sutherland–Hodgman 算法，依次针对六个裁剪平面裁剪多边形。裁剪不是简单删除外部顶点，而是保留三角形真正位于视野内的区域。
>
> ```c++
> static void clipAgainst(
>  std::array<ClipVertex, kMaxClippedPolygonVertices>& polygon,
>  size_t& count, glm::vec4 const& plane
> );
> ```
>
> 该函数一次处理一个平面，计算每个顶点的 $s=dot(plane,vertex.clip)$ 来判断它是否在平面的保留侧：s≥0 表示在内部或边界，s<0 表示在外部。沿多边形边界检查每条 A→B 的边，包括最后一个顶点到第一个顶点的边。
>
> | 起点 A | 终点 B | 保留      |
> | ------ | ------ | --------- |
> | 内     | 内     | B         |
> | 内     | 外     | 交点 I    |
> | 外     | 内     | 交点 I、B |
> | 外     | 外     | 无        |
>
> 当一条边跨越裁剪面时，用 $t=s_A/(s_A-s_B)$ 计算交点，同时使用 t 插值位置、法线和 UV，保证新顶点的属性也正确。
>
> 例如，一个顶点在平面外、两个顶点在平面内的三角形，会在两条穿越边界的边上产生两个交点，裁剪后可能得到四边形。
>
> 使用临时数组保存每次裁剪的输出，避免覆盖还未处理的边；依次处理六个平面后，不足三个顶点则丢弃，否则扇形三角化 (0,1,2)、(0,2,3)……。每个平面最多净增一个顶点，因此容量上界为 3+6=9（需避免重复边界顶点）。

### 14. 齐次空间裁剪后保留的空间有什么特点？

> [!TIP]
>
> $$
> -w\le x,y,z\le w
> $$
>
> 对应左右、上下、近远六个裁剪面。透视除法之后才成为范围 [-1,1] 的 NDC 立方体。

### 15. 为什么在第一个函数中只需要使用顶点数据，而在第二个函数中开始需要使用边的数据？

> [!TIP]
>
> 第一个函数只需要把每个独立顶点进行变换，不依赖其他顶点，也无需知道它们之间的连接关系。
>
> 而第二个函数要进行裁剪：即使某个顶点在视野外，它与其他顶点组成的边仍可能穿过视野边界。为了保留可见区域，必须计算这条边与裁剪面的交点。
>
> 因此 buildScreenTriangles() 需要使用 indices 将顶点组装成三角形。三角形的边由相邻顶点隐式确定，不需要单独存储边数组。

### 16. 解释透视除法的具体步骤，以及它实现了什么效果。

> [!TIP]
>
> 将裁剪坐标的前三个分量分别除以第四个分量：
>
> $$
> p_{ndc}=\frac{p_{clip}.xyz}{w_{clip}}
> $$
>
> 这一步把经过裁剪的顶点转换到 NDC，三个坐标的范围成为 [-1,1]。
>
> 因为透视投影的 w 与相机空间深度相关，对于两个实际大小相同的物体，远处物体的 w 更大，除以 w 后的投影也更小，从而产生近大远小的效果。
>
> 必须先裁剪再透视除法，否则当几何跨越相机平面时可能遇到 w=0 或负值，造成无穷大或方向翻转。程序还会保存 1/w，供后面的属性插值使用。

### 17. 透视除法后的视口变换为什么使用 0.5 * x + 0.5？

> [!TIP]
>
> NDC 的坐标范围是 [-1,1]，而屏幕以 0 为起始坐标。因此乘 0.5 将区间长度缩小一半，再加 0.5 平移到 [0,1]，使 -1、0、1 分别对应 0、0.5、1。
>
> $$
> x_s=(0.5x_{ndc}+0.5)W,\qquad
> y_s=(0.5y_{ndc}+0.5)H
> $$
>
> 再分别乘屏幕宽高就得到屏幕空间坐标。深度同样映射到 [0,1]，但不乘屏幕尺寸。本项目原点位于左下角，Y 轴向上。

### 18. 为什么需要进行背面剔除？

> [!TIP]
>
> 通常不需要渲染背向相机的三角形，剔除可减少光栅化和着色开销。
>
> ```c++
> float area = glm::cross(b - a, c - a);
> if (area <= 0.0f) continue;
> ```
>
> 屏幕空间的二维叉积表示两倍有向面积。正值为逆时针正面，负值为顺时针背面，零为退化三角形。
>
> 背面剔除判断朝向，深度测试判断遮挡，二者作用不同。

### 19. buildScreenTriangles() 函数的输出是什么？

> [!TIP]
>
> std::vector<ScreenTriangle>，包含裁剪、三角化、透视除法、视口变换、背面剔除后的屏幕空间三角形。
>
> 每个三角形保存三个 ScreenVertex 及 tangent、bitangent。输出数量可以少于或多于原始三角形数。
>
> 完全不可见的三角形会消失，而被裁剪面切过的三角形可能变成多边形，再经过三角化生成多个三角形。因此输出数量与原始数量并不一定相等。

### 20. 计算包围盒和像素覆盖测试分别在做什么？具体是如何实现的？

> [!TIP]
>
> 包围盒用于缩小像素遍历范围。如果每个三角形都检查整个屏幕，会浪费大量计算。程序先对三个顶点分别取 x、y 的最小值和最大值，使用 floor/ceil 得到一个完整包住三角形的矩形，再将其限制在合法的屏幕范围内。
>
> 然而矩形中的许多点仍在三角形外部。因此遍历每个候选像素时，取像素中心 P=(x+0.5,y+0.5)，利用二维叉积判断 P 与三条有向边的位置关系。
>
> 对于本项目使用的逆时针三角形，如果 P 在每条边的左侧（或恰好在边上），三个边函数均非负，说明 P 被三角形覆盖。否则直接跳过。
>
> 包围盒是快速筛选候选区域，覆盖测试才真正决定哪些像素属于当前三角形。

### 21. 具体解释当前像素相对于三角形三个顶点的权重计算方式。

> [!TIP]
>
> 对于屏幕三角形 ABC 和像素中心 P，可将三角形分为 PBC、PCA、PAB 三个小三角形。利用这些子三角形的有向面积与原三角形面积的比例，计算 P 相对于三个顶点的权重。
>
> ```c++
> float area = glm::cross(b - a, c - a);
> float alpha = glm::cross(b - p, c - p) / area;
> float beta  = glm::cross(c - p, a - p) / area;
> float gamma = glm::cross(a - p, b - p) / area;
> ```
>
> 二维叉积得到的是两倍有向面积，因此比例中的两倍可以抵消。alpha 对应 A，使用的是与 A 相对的子三角形 PBC。当 P 移动到 A 时，PBC 与原三角形面积相同，alpha=1，另外两个权重为 0。
>
> 三个权重的和为 1。如果 P 在三角形内部，则权重均非负；如果在外部，则至少有一个权重为负。

### 22. 具体解释重心坐标的计算方式及其目的。

> [!TIP]
>
> 重心坐标描述一个点可以由三角形的三个顶点按一定比例组合得到：
>
> $$
> P=\alpha A+\beta B+\gamma C,\qquad
> \alpha+\beta+\gamma=1
> $$
>
> 按照上一题的面积比计算三个权重。三角形重心处三个权重均为 1/3，在某个顶点处其对应权重为 1、另两个为 0。
>
> 重心坐标不仅可以判断像素是否在三角形内部，也可以告诉渲染器该像素处于三个顶点之间的什么位置，从而插值得到深度、法线、UV 等属性。注意透视投影下，世界位置、法线与 UV 需要使用修正后的重心权重。

### 23. 具体解释深度插值与深度测试的实现过程及其目的。

> [!TIP]
>
> 一个屏幕像素可能同时被多个三角形覆盖。为了正确显示遮挡关系，需要选择距离相机最近的表面。
>
> 首先使用屏幕重心坐标插值得到当前像素的窗口空间深度：
>
> $$
> z=\alpha z_A+\beta z_B+\gamma z_C
> $$
>
> ```c++
> size_t pixelIndex = size_t(y) * extent.x + x;
> if (depth >= depthBuffer[pixelIndex]) continue;
> depthBuffer[pixelIndex] = depth;
> ```
>
> 利用二维像素位置计算深度数组中的一维下标，读取之前保存的最近深度。如果新深度不比已有深度小，就说明当前表面被遮挡（或深度相同），跳过该像素；否则更新深度，并通过着色计算覆盖旧颜色。
>
> 深度缓冲区每帧初始化为 1.0，所有物体共享同一缓冲区，因此绘制不透明物体时不需要预先按照远近排序。
>
> 这里的深度已经经过透视除法并映射到 [0,1]，可以直接使用屏幕重心坐标插值，不需要再进行透视校正。

### 24. 具体解释每个像素的纹理相关数值是如何计算得到的。

> [!TIP]
>
> 模型只在顶点处提供 UV、世界位置和法线，没有给每个屏幕像素直接提供属性。因此确认像素被覆盖并通过深度测试后，必须根据三个顶点插值得到该像素的表面属性。
>
> 透视投影会改变远近物体在屏幕上的比例，屏幕上两个顶点的中点不一定是三维空间中的中点。如果直接使用普通屏幕重心坐标插值 UV，斜向远处延伸的表面可能出现不正确的纹理拉伸。
>
> 因此使用 Perspective-Correct Interpolation（透视正确插值）：
>
> $$
> Q=\frac{\sum_i\lambda_i Q_i/w_i}{\sum_i\lambda_i/w_i}
> $$
>
> λ_i 为屏幕重心权重，w_i 为顶点裁剪坐标第四分量。程序使用之前保存在 screenAndInvW.w 中的 1/w 修正三个权重，重新归一化后插值世界位置、法线和 UV。法线插值后还需归一化。
>
> 获得 UV 后，调用 CpuSampler 从材质纹理中读取相应数值。纹理不仅提供基础颜色，也可以提供影响光照的其他属性。
>
> | 纹理               | 用途                       |
> | ------------------ | -------------------------- |
> | Base Color         | 基础颜色                   |
> | Metallic Roughness | G 通道粗糙度、B 通道金属度 |
> | Normal             | 切线空间法线               |
> | Occlusion          | R 通道遮蔽值               |
> | Emissive           | 自发光                     |
>
> 最后 pbrShade() 根据这些表面属性、材质、相机以及光源信息计算像素颜色，并写入 colorBuffer[pixelIndex]。

### 25. （补充）Tangent、Bitangent 和 TBN 分别是什么？

> [!TIP]
>
> Tangent、Bitangent、Normal 分别是切线、副切线和法线。切线和副切线根据世界空间的边及 UV 差值构造，描述纹理 U、V 方向在物体表面对应的方向，法线则垂直于表面。
>
> 法线贴图中的法线一般是相对于表面局部坐标系的方向，不能直接用于世界空间中的光照计算。TBN 将切线空间法线转换到世界空间，使模型在不增加三角形数量的情况下也能表现细微的凹凸感。

## Project 2: Ray Tracing

### 1. 为什么要光线追踪，我们不是已经有了光栅化方法绘制场景了吗？

> [!TIP]
>
> Project 1 的光栅化首先将物体投影到屏幕，确定每个像素看到哪个表面，再使用局部光照模型进行着色。虽然能够绘制三维场景，但仅确定可见表面并不能直接知道光线经过多次反射或折射后如何到达这个表面。
>
> Project 2 从每个像素发射相机光线，找到最近的物体，再根据材质产生下一条光线并继续追踪，从而沿着光传播的路径估计最后进入相机的光。
>
> 路径追踪可以自然地表现反射、折射、间接光照等现象，但计算成本更高，且有限的随机采样会产生噪声。光栅化也能通过其他算法实现类似效果，二者并非互相替代。

### 2. 什么是 Rendering Equation？各项是什么意思？

> [!TIP]
>
> 渲染方程描述表面一点的出射光如何由自发光和所有入射光的反射贡献组成。
>
> $$
> L_o(x,\omega_o)=L_e(x,\omega_o)+
> \int_{\Omega^+}f_r(x,\omega_i,\omega_o)
> L_i(x,\omega_i)(n\cdot\omega_i)\,d\omega_i
> $$
>
> | 符号  | 含义                     |
> | ----- | ------------------------ |
> | x     | 表面上的位置             |
> | ω_o   | 出射方向                 |
> | ω_i   | 指向入射光来源的方向     |
> | L_o   | 出射辐射亮度             |
> | L_e   | 自发光辐射亮度           |
> | L_i   | 入射辐射亮度             |
> | f_r   | BRDF，描述表面如何反射光 |
> | n·ω_i | 入射方向与法线夹角的余弦 |
> | Ω⁺    | 法线上方的半球           |
> | dω_i  | 立体角微元               |
>
> 这是表面反射形式的渲染方程；若还要描述透射，应扩展至 BSDF。
>
> 积分的意义：一个表面可能同时从很多方向接收到光，因此不能只计算某一个方向。每个方向的贡献取决于入射光亮度、材质的反射能力和光线与表面的夹角。当光线接近平行于表面时，单位表面面积接收到的能量减少，余弦项也趋近于零。
>
> 路径追踪中的入射光可能来自环境，也可能来自另一个表面反射过来的光。因此求一个表面的出射光会依赖其他表面的出射光，需要沿光线路径继续追踪。

### 3. 什么是 BRDF？Lambertian 材质的 BRDF 是什么？

> [!TIP]
>
> BRDF（Bidirectional Reflectance Distribution Function，双向反射分布函数）描述材质如何将指定方向的入射辐照度转化为指定方向的出射辐射亮度。它不是光源强度或最终颜色，而是渲染方程中描述材质反射行为的函数。
>
> $$
> f_r=\frac{dL_o}{dE_i}
> $$
>
> Lambertian 材质的出射辐射亮度不随观察方向改变，因此它的 BRDF 与方向无关：
>
> $$
> f_r=\frac{\rho}{\pi}
> $$
>
> ρ 是反照率（albedo），表示能够反射多少比例的入射光能。半球上余弦项的积分等于 π，因此除以 π 才能使整个半球的反射能量比例等于 ρ，满足能量守恒。

### 4. 什么是 Monte Carlo Integration？如何按照 PDF p(x) 采样来估计积分？

> [!TIP]
>
> 渲染方程要求计算整个半球上所有入射方向的贡献，但实际场景中的入射光很难直接通过数学表达式求出。Monte Carlo Integration（蒙特卡洛积分）通过随机采样，用有限样本的平均值估计积分。
>
> 设 f(x) 是被积函数，p(x) 是用于采样的概率密度函数（PDF）。把积分改写为期望：
>
> $$
> I=\int_Df(x)\,dx
> =\int_D\frac{f(x)}{p(x)}p(x)\,dx
> =\mathbb E_{X\sim p}\left[\frac{f(X)}{p(X)}\right]
> $$
>
> 既然积分等于一个随机变量的期望，就可以对从 p 中独立采出的 N 个样本取平均：
>
> $$
> \hat I=\frac1N\sum_{i=1}^{N}\frac{f(X_i)}{p(X_i)}
> $$
>
> 之所以要除以 p(X_i)，是因为不同位置的采样密度可能不同。某个区域被采到的次数更多，每次采样的贡献就必须相应减小，否则会过度强调这个区域。p 在 f 非零的区域应为正。
>
> 路径追踪正是通过随机选择散射方向，并不断增加每个像素的路径样本来估计光照积分。

### 5. 什么是重要性采样？为什么 Lambertian 材质在 trace() 中只需要乘 albedo？

> [!TIP]
>
> 重要性采样让贡献较大的方向更容易被采到，以降低估计方差。
>
> 将蒙特卡洛积分应用于渲染方程，单次反射采样的权重乘子为：
>
> $$
> \frac{f_r\cos\theta}{p(\omega)}
> $$
>
> Lambertian 的 BRDF 为 ρ/π，余弦加权半球采样的 PDF 为 cosθ/π，因此：
>
> $$
> \frac{(\rho/\pi)\cos\theta}{\cos\theta/\pi}=\rho
> $$
>
> 所以只需要将路径吞吐量乘以 material.albedo（不能再乘第二次）。
>
> 因此代码中不必对每次漫反射显式计算整个半球的积分：余弦加权采样已经把 BRDF、余弦项和 PDF 的关系体现到采样权重里，最后只剩 albedo。这个抵消结论适用于本实验的 Lambertian 采样，不能直接推广至其他所有材质。

### 6. 这个实验的输入和输出分别是什么？

> [!TIP]
>
> ```c++
> void CpuRayTracer::render(
>  glm::mat4 const& cameraToWorld,
>  glm::mat4 const& rasterToCamera
> );
> ```
>
> | 输入              | 含义                         |
> | ----------------- | ---------------------------- |
> | cameraToWorld     | 相机空间到世界空间的变换矩阵 |
> | rasterToCamera    | 像素空间到相机空间的变换矩阵 |
> | m_scene           | 场景数据                     |
> | m_skybox          | 天空盒环境                   |
> | m_width、m_height | 图像尺寸                     |
> | m_rngStates       | 每个像素的随机数状态         |
>
> 输出为 m_average（每像素累积平均 RGB）和 m_frame（输出纹理）。render() 返回 void。

### 7. 场景是如何表示的？Scene 的数据结构包含哪些成员？

> [!TIP]
>
> ```c++
> std::vector<Sphere> m_spheres;
> std::vector<Primitive> m_primitives;
> std::vector<Triangle> m_triangles;
> std::vector<Vertex> m_vertices;
> std::vector<Material> m_materials;
> std::vector<BVHNode> m_nodes;
> ```
>
> | 成员         | 含义                           |
> | ------------ | ------------------------------ |
> | m_spheres    | 球体                           |
> | m_primitives | 统一的图元引用记录             |
> | m_triangles  | 三角形（顶点索引）             |
> | m_vertices   | 顶点的世界位置、法线和纹理坐标 |
> | m_materials  | 材质                           |
> | m_nodes      | BVH 节点数组                   |
>
> 场景构建时将模型顶点变换到世界空间，创建 Primitive 并构建 BVH，最后按 BVH 叶节点的顺序重排 Primitive。
>
> 这些数组配合使用：几何和材质分开保存，Primitive 像一条连接记录一样，把一个几何形状与相应材质关联起来。BVH 不必复制全部几何数据，只需要借助索引访问 Primitive，再找到真正要进行求交的球体或三角形。

### 8. Sphere、Triangle、Vertex 和 Primitive 分别是什么数据结构？如何获取具体图元？

> [!TIP]
>
> ```c++
> struct Sphere {
>  glm::vec3 position;
>  float radius;
> };
> struct Triangle {
>  uint32_t v[3];
> };
> struct Vertex {
>  glm::vec3 position;
>  glm::vec3 normal;
>  glm::vec2 texCoord;
> };
> struct Primitive {
>  enum class Type : int { Sphere = 0, Triangle = 1 };
>  Type type;
>  uint32_t shapeIndex;
>  uint32_t materialIndex;
> };
> ```
>
> Primitive 是图元的统一引用记录，而不直接存储全部几何数据。
>
> type 区分球体和三角形；shapeIndex 是对应几何数组的索引；materialIndex 是材质数组的索引。
>
> ```c++
> // The fourth sphere.
> m_scene->spheres()[3];
> 
> // The first vertex of the second triangle.
> m_scene->vertices()[m_scene->triangles()[1].v[0]];
> 
> // Access a sphere primitive's geometry.
> m_scene->spheres()[primitive.shapeIndex];
> ```
>
> 遍历 BVH 时，先获得一个 Primitive，根据 type 判断它是球体还是三角形，再根据 shapeIndex 找到具体数据。如果是三角形，还需要通过 v 数组中的三个顶点索引找到三个实际的 Vertex。Primitive 是统一的组织方式，并不是球体或三角形本身。

### 9. Ray 和 Hit 分别是什么？各成员的含义是什么？

> [!TIP]
>
> ```c++
> struct Ray {
>  glm::vec3 origin;
>  glm::vec3 direction;
>  float tMax;
> };
> struct Hit {
>  Primitive primitive;
>  glm::vec3 position;
>  glm::vec3 normal;
>  uint32_t materialIndex;
> };
> ```
>
> 光线方程：
>
> $$
> r(t)=o+td
> $$
>
> | Ray 成员  | 含义                             |
> | --------- | -------------------------------- |
> | origin    | 起点 o                           |
> | direction | 传播方向 d（本项目归一化）       |
> | tMax      | 允许的最大 t，命中后记录最近距离 |
>
> Hit 存储命中的图元、世界空间交点、法线及材质索引。最近交点距离已经记录在 ray.tMax 中。
>
> Ray 表示待追踪的光线，Hit 表示与表面相交后的结果。初始 tMax 是一个很大的数，求交中发现更近的物体时会不断缩短。之后根据 Hit 中的交点、法线和材质，才能构造下一段散射光线。

### 10. Material 的数据结构是什么？实验中包含哪些材质？

> [!TIP]
>
> ```c++
> struct Material {
>  enum class Type { Lambertian, Metal, Dielectric };
>  Type type;
>  float ior;
>  float fuzz;
>  glm::vec3 albedo;
> };
> ```
>
> | 成员   | 含义                    |
> | ------ | ----------------------- |
> | type   | 材质类型                |
> | ior    | 折射率                  |
> | fuzz   | 金属反射的随机扰动程度  |
> | albedo | RGB 反照率/路径衰减系数 |
>
> 本项目有 Lambertian（漫反射）、Metal（金属反射）和 Dielectric（电介质，如玻璃）。

### 11. 什么是 AABB？如何计算球体和三角形的 AABB？

> [!TIP]
>
> AABB（Axis-Aligned Bounding Box）是由六个与坐标轴平行的平面围成的长方体，与任意形状的物体相比，它更容易进行光线求交，因此常用于快速判断光线是否可能命中物体。
>
> ```c++
> struct AABB {
>  glm::vec3 min;
>  glm::vec3 max;
> };
> ```
>
> min、max 保存盒子在三个坐标轴上的最小和最大值。
>
> 对于球体，只需对球心的每个分量分别减去和加上半径。对于三角形，分别取三个顶点在 x、y、z 轴上的最小和最大值。
>
> 若要用一个更大的盒子包住两个 AABB，则对两个 min 取逐分量最小值，对两个 max 取逐分量最大值。BVH 就利用这种合并方式构造父节点的包围盒。

### 12. intersectAABB() 做了什么？Slab Method 的原理是什么？

> [!TIP]
>
> ```c++
> static bool intersectAABB(Ray const& ray, AABB const& box);
> ```
>
> 该函数判断一条光线在有效 t 范围内是否可能与包围盒相交，返回布尔值，不修改光线或具体交点。
>
> Slab 是两个平行平面之间的区域。AABB 是 x、y、z 三个方向的 Slab 的交集。只要存在一段时间使光线同时处在三个 Slab 内，就说明它穿过了盒子。
>
> 对每个轴，让光线分别与 min 和 max 平面求交：
>
> $$
> t_0=\frac{min_i-o_i}{d_i},\qquad
> t_1=\frac{max_i-o_i}{d_i}
> $$
>
> 若方向分量为负，光线先经过 max 再经过 min，因此要交换 t0、t1，使它们代表进入和离开时间。
>
> 初始区间为 [0,ray.tMax]，之后不断与每个轴的区间取交集，即进入时间取最大值、离开时间取最小值。例如三个轴的区间是 [1,5]、[2,6]、[3,4]，如果 tMax≥4，共同区间就是 [3,4]，说明光线穿过盒子。若进入时间大于离开时间，就没有任何 t 能够同时满足三个轴的条件。
>
> 若方向分量为零或极接近零，光线平行于相应 Slab 的平面：起点在外部则无交，起点在内部则该轴不限制时间区间。

### 13. 什么是 BVH？为什么需要使用 BVH？

> [!TIP]
>
> BVH（Bounding Volume Hierarchy）是层次包围盒树，将场景图元逐层组织起来，每个节点的 AABB 都包住该节点的所有后代图元。
>
> 如果每条光线都依次与所有球体和三角形进行精确求交，在复杂场景中会十分耗时。BVH 先判断是否与一个包含大量物体的盒子相交：如果连盒子都碰不到，就不可能命中盒内任何图元，因此可以直接跳过整个子树。
>
> 如果盒子命中，则继续检查更小的子盒子，到达叶节点后才进行精确求交。包围盒命中只是表示内部可能有交点，并不表示已经命中物体。BVH 的作用是通过较便宜的盒子测试减少昂贵的图元求交次数。

### 14. BVHNode 的数据结构是什么？如何区分叶节点和内部节点？

> [!TIP]
>
> ```c++
> struct BVHNode {
>  AABB bounds;
>  int first;
>  int second;
> 
>  bool isLeaf() const noexcept {
>      return second < 0;
>  }
> };
> ```
>
> | 成员   | 内部节点     | 叶节点         |
> | ------ | ------------ | -------------- |
> | bounds | 子树的包围盒 | 图元的包围盒   |
> | first  | 左子节点索引 | 第一个图元索引 |
> | second | 右子节点索引 | 图元数量的负值 |
>
> 例如 first=7、second=-3，代表包含 primitives[7]、[8]、[9]。
>
> 根节点是 nodes[0]，整棵树通过数组索引连接，而不是通过指针连接。
>
> 这样同一结构可以表示两类节点：内部节点的两个整数用于找到其他 BVHNode，叶节点的两个整数则用于找到一段实际需要求交的 Primitive，无需再单独定义一套叶节点结构。

### 15. BVH 是如何构建的？输入和输出是什么？

> [!TIP]
>
> 输入是球体、三角形、顶点与统一图元记录，输出是 BVH 节点数组和重排后的图元索引。
>
> 构建前先为所有图元计算 AABB，再从包含整个场景的根节点开始递归构建。每次递归会计算当前图元区间的总包围盒，以及所有图元包围盒中心的分布范围。
>
> 为了让划分后的子树尽量紧凑，程序选择中心分布的最长轴，将图元按中心的位置划分到 12 个桶，然后利用表面积启发式（SAH）选择分割位置。基本思想是让两侧的盒子尽量小、图元数量适当，这样在遍历时才容易排除大片区域。
>
> 确定分割后，把图元索引重新组织成两个连续区间，递归建立左右子树，并记录子节点索引。如果只剩一个图元、中心无法继续划分或者达到深度限制，就停止递归，建立叶节点。
>
> 最终 Scene 按 BVH 构建结果重排 Primitive，使每个叶节点都包含一段连续的图元。不用背诵分桶代价的具体计算，重点理解为何划分、何时停止、如何组织节点。

### 16. CpuRayTracer::intersect() 是如何使用 BVH 的？为什么需要栈？

> [!TIP]
>
> CpuRayTracer::intersect(Ray& ray, Hit& hit) 寻找光线在场景中的最近交点，返回是否命中，并通过引用更新交点信息。
>
> 遍历从 nodes[0] 根节点开始。每访问一个节点，先调用 intersectAABB() 测试它的包围盒。如果没有命中，就跳过整个子树；如果命中，则根据节点类型决定下一步做什么。
>
> 遇到内部节点时，先把右子节点索引压入栈中，再继续访问左子节点：
>
> ```c++
> stack[stackSize++] = node.second;
> nodeIndex = node.first;
> continue;
> ```
>
> 栈记录的是还没有访问的分支。到达叶节点后，根据 first 和 second 取得对应的图元区间，对其中的图元逐一调用 intersectPrimitive()，更新当前最近的交点。
>
> 当前节点处理结束或未命中时，从栈中弹出之前保存的右子节点继续遍历。直到栈为空，所有可能命中的分支都已检查完毕。
>
> 这属于使用显式栈的深度优先遍历（DFS）。先访问左节点只是遍历顺序，不保证更近的表面先被访问，所以还需要 tMax 维护最近交点。

### 17. intersectPrimitive() 的作用是什么？为什么需要更新 ray.tMax？

> [!TIP]
>
> ```c++
> bool intersectPrimitive(
>  Ray& ray, Primitive const& primitive, Hit& hit
> ) const;
> ```
>
> 该函数是 BVH 遍历和精确图元求交之间的连接。叶节点只提供 Primitive，因此先根据类型与 shapeIndex 找到对应的 Sphere 或 Triangle，再调用其求交函数。若成功命中，就把位置、法线、材质与图元记录写入 Hit。
>
> 第一次发现交点并不意味着它最近，所以只接受：
>
> $$
> kEpsilon<t<ray.tMax
> $$
>
> 例如先发现距离 10 的物体，就将 tMax 设为 10；后来发现距离 3 的物体，就把 tMax 缩短至 3，同时替换 Hit。如果再发现距离 8 的物体，则不能覆盖较近的结果。
>
> 包围盒测试也使用当前 tMax，因此位于最近交点之后的区域可以直接剪枝。它同时解决最近交点维护和遍历效率的问题。

### 18. 光线与球体是如何求交的？输入和输出是什么？

> [!TIP]
>
> ```c++
> static bool intersectSphere(
>  Ray& ray, Sphere const& sphere,
>  glm::vec3& hitPosition, glm::vec3& hitNormal
> );
> ```
>
> 如果光线上的某个点 o+td 到球心 c 的距离恰好等于球半径 R，那么这个点就是球面上的交点：
>
> $$
> \|o+td-c\|^2=R^2
> $$
>
> 展开后可得到关于 t 的一元二次方程。判别式小于 0 代表无交点，等于 0 表示相切，大于 0 则可能有两个交点，分别对应进入与离开球面的地方。
>
> 先尝试较小的根。如果它在光线起点后方或过于接近起点，还需要尝试较大根。例如从球内部发出的光线，小根可能是负数，较大根才是前方的出射点。最终选择满足 epsilon<t<tMax 的最近有效根。
>
> 得到 t 后通过 ray.at(t) 计算交点，并将球心指向交点的向量归一化作为外法线。更新 tMax、交点和法线并返回 true；没有有效根就返回 false。

### 19. 光线与三角形是如何求交的？重心坐标有什么作用？

> [!TIP]
>
> ```c++
> static bool intersectTriangle(
>  Ray& ray, Vertex const& a, Vertex const& b,
>  Vertex const& c, glm::vec3& hitPosition,
>  glm::vec3& hitNormal
> );
> ```
>
> Möller–Trumbore 算法的基本思路是让光线上的某一点与三角形平面上的某一点相等：
>
> $$
> o+td=A+\beta(B-A)+\gamma(C-A)
> $$
>
> 左边表示沿光线前进 t 后的位置，右边表示从 A 顶点沿两条边移动所得到的位置。通过解方程，同时得到交点距离 t 与重心坐标 β、γ。
>
> 先排除平行、退化等无法得到有效解的情况，再判断解是否满足 β≥0、γ≥0、β+γ≤1，否则光线可能只穿过三角形所在的无限平面，没有命中实际三角形。同时检查 t 是否在有效距离区间内。
>
> 命中后用权重 (1-β-γ,β,γ) 插值三个顶点的法线并归一化；更新交点及 tMax。这里直接在世界空间求出重心坐标，不需要 Project 1 中的透视正确插值。

### 20. generateRay() 如何从屏幕像素生成一条光线？

> [!TIP]
>
> ```c++
> auto const cameraOrigin = glm::vec3(
>  cameraToWorld * glm::vec4(0, 0, 0, 1));
> auto const cameraDirection = glm::vec3(
>  rasterToCamera * glm::vec4(pixelPosition, 0.0f, 1.0f));
> return {cameraOrigin, glm::normalize(glm::vec3(
>  cameraToWorld * glm::vec4(cameraDirection, 0.0f)))};
> ```
>
> Project 1 将三维顶点投影到屏幕，这里恰好要反过来，从屏幕的一个像素确定三维空间中的视线方向。
>
> 首先把相机局部坐标系的原点 (0,0,0) 转换到世界空间，得到光线的实际起点。之后将像素坐标通过逆视口和逆投影变换回相机空间，从相机原点朝向对应位置的方向就是穿过该像素的观察方向。
>
> 相机可能在世界空间中发生旋转，因此还需要将该方向变换到世界空间。此时使用 w=0，因为方向不应受到平移影响，而光线起点使用 w=1 接受平移。最后将方向归一化，与起点一起构造 Ray。

### 21. trace() 是如何追踪一条光线路径的？color 的含义是什么？

> [!TIP]
>
> trace(Ray ray, uint32_t& rngState) 沿一条相机光线追踪完整的随机光线路径，返回本次路径采样得到的 RGB。
>
> ```c++
> glm::vec3 color{1.0f};
> for (int step = 0; step < kMaxTraceDepth; ++step) {
>  Hit hit;
>  if (!intersect(ray, hit))
>      return color * m_skybox->sample(ray.direction);
> 
>  auto const& material = m_scene->materials()[hit.materialIndex];
>  color *= material.albedo;
>  // Scatter according to material.type.
>  // Update the ray or terminate the path.
> }
> return color;
> ```
>
> 一开始将 color 初始化为 (1,1,1)，代表光线还未经过任何材质衰减。每次循环先调用 intersect()，找到当前光线传播方向上的最近交点。
>
> 如果命中某个表面，就根据 Hit 找到材质，通过 albedo 更新累计吞吐量。例如经过红色表面时，路径可能保留更多红色分量，而使其他分量衰减。然后根据材质决定下一条光线的方向，从交点继续追踪。
>
> 如果最终没有命中任何物体，就说明该方向可以看到环境。程序沿光线逃逸方向采样天空盒，再乘以一路累积的吞吐量，作为这条随机路径对相机像素的颜色贡献。
>
> 所以 color 是路径的累计权重（throughput），不是每次击中物体时产生的颜色相加。当前实验框架最多追踪 16 次；若散射失败或达到深度限制后返回当前 color，这是本实验特定的终止约定，并非通用的物理路径追踪规则。

### 22. Lambertian 材质如何与光线交互？余弦加权采样和 LocalCoord 有什么作用？

> [!TIP]
>
> Lambertian 是理想漫反射材质。它的散射方向不像镜面那样固定，而是在表面法线上方的半球内随机选择。本项目使用余弦加权采样，使接近法线的方向更容易被采到，从而得到第 5 题的权重抵消关系。
>
> cosineWeightedSampleHemisphere() 生成的是围绕局部 Z 轴的半球方向，但真实表面的法线可以朝任意方向，所以不能直接将采出的方向视为世界空间方向。
>
> createLocalCoord() 以表面的法线为 n，构造两个垂直于它的单位向量 s、t，建立局部正交坐标系。toWorld() 把局部采样方向转换到世界空间，使整个散射半球实际朝向交点的法线。
>
> 最后将光线起点移动到表面外侧，更新归一化后的方向并恢复 tMax，然后继续追踪。albedo 的衰减由 trace() 统一处理。

### 23. Metal 材质如何与光线交互？fuzz 有什么作用？

> [!TIP]
>
> 理想金属镜面满足入射角等于反射角。设 d 为入射传播方向，n 为单位法线，镜面反射方向为：
>
> $$
> r=d-2(d\cdot n)n
> $$
>
> 为了模拟粗糙的金属表面，本项目在理想反射方向周围生成随机扰动，根据 fuzz 调节扰动幅度，再归一化得到最终方向。
>
> fuzz=0 时得到理想镜面；fuzz 越大，反射光线越分散，因此反射影像越模糊。如果扰动之后的方向指向表面下方，即与法线的点积不为正，则认为本次散射无效，否则更新光线并继续追踪。这是实验中的简化金属散射模型。

### 24. Dielectric 材质如何与光线交互？什么是 Fresnel 和全内反射？

> [!TIP]
>
> Dielectric 是电介质，例如玻璃。与金属不同，当光线经过电介质的边界时，既可能发生反射，也可能进入或离开介质并发生折射。
>
> 首先计算入射传播方向 d 与外法线 n 的点积，判断光线处于哪个介质。假设外部为空气（折射率为 1）：
>
> | 状态       | 判定       | 折射率比 η=n₁/n₂ |
> | ---------- | ---------- | ---------------- |
> | 从空气进入 | dot(d,n)<0 | 1/ior            |
> | 从介质离开 | dot(d,n)>0 | ior              |
>
> 折射计算中的法线需要朝向入射介质，所以当光线从物体内部离开时，使用反向法线。折射方向遵循 Snell 定律：
>
> $$
> n_1\sin\theta_i=n_2\sin\theta_t
> $$
>
> 当光线从高折射率介质射向低折射率介质，入射角超过临界角时，折射方向不存在，只能反射，这就是全内反射。
>
> 如果折射可行，还需要判断反射概率。Fresnel 方程描述反射率如何随入射角和折射率变化，例如贴近玻璃表面方向观察时通常比垂直观察时更容易看到反射。本项目使用 Schlick 近似：
>
> $$
> R=R_0+(1-R_0)(1-\cos\theta)^5,\qquad
> R_0=\left(\frac{1-ior}{1+ior}\right)^2
> $$
>
> 实际代码先判断是否全内反射，如果发生则必须反射；否则生成一个 [0,1) 的随机数，小于反射概率 R 时走反射分支，否则走折射分支。每次只追踪其中一条方向，多个随机路径的平均体现两种现象的比例。
>
> 最终根据选定方向将起点移到正确的一侧，更新光线方向和 tMax，继续追踪。

### 25. 为什么散射后需要修改 ray.origin、ray.direction、ray.tMax？多个样本如何得到最终颜色？

> [!TIP]
>
> #### 散射光线
>
> 每次散射都产生一段新的光线，其起点应该位于刚才的交点，方向由对应材质的散射算法决定。
>
> 由于浮点误差，如果新光线正好从表面出发，下一次求交可能再次命中同一个表面，产生 self-intersection。代码会沿正确的表面一侧偏移很小的 kEpsilon：反射留在原介质一侧，折射则进入另一侧。
>
> 旧 tMax 保存的是上一段光线的最近交点距离，而新光线换了起点，距离应该重新计算。因此必须把它重置为最大有限 float。
>
> #### 采样积累
>
> 路径方向具有随机性，单条路径给某个像素的颜色估计可能波动较大。每次 render() 为每个像素生成一个新样本，再与之前的平均颜色合并。
>
> ```c++
> float sampleWeight = 1.0f / float(m_completedSamples + 1);
> average += (color - average) * sampleWeight;
> ```
>
> 这里 sampleWeight 是 1/(已完成的样本数+1)。把新样本与旧平均值的差乘以这个系数，再加到旧平均值上，便得到新的平均值，不需要保存所有历史样本。
>
> 随着样本增加，随机噪声一般会逐渐降低。如果相机移动或者场景改变，之前的样本已经不对应当前画面，必须清空旧平均和样本计数。

## 数学公式

### Project 1

| 知识点       | 公式                                                     |
| ------------ | -------------------------------------------------------- |
| MVP          | $p_{clip}=PVMp_{local}$                                  |
| 透视除法     | $p_{ndc}=p_{clip}.xyz/w_{clip}$                          |
| 重心坐标     | $P=\alpha A+\beta B+\gamma C,\quad\alpha+\beta+\gamma=1$ |
| 透视正确插值 | $Q=\frac{\sum_i\lambda_i Q_i/w_i}{\sum_i\lambda_i/w_i}$  |

### Project 2

**Rendering Equation：**

$$
L_o(x,\omega_o)=L_e(x,\omega_o)+
\int_{\Omega^+} f_r(x,\omega_i,\omega_o)
L_i(x,\omega_i)(n\cdot\omega_i)\,d\omega_i
$$

| 知识点                  | 公式                                       |
| ----------------------- | ------------------------------------------ |
| Lambertian BRDF         | $f_r=\rho/\pi$                             |
| Monte Carlo Integration | $\hat I=\frac1N\sum_{i=1}^N f(X_i)/p(X_i)$ |
| 光线方程                | $r(t)=o+td$                                |
| 镜面反射                | $r=d-2(d\cdot n)n$                         |
| Snell 折射定律          | $n_1\sin\theta_i=n_2\sin\theta_t$          |