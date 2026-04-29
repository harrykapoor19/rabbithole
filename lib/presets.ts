export const SUPPLY_CHAIN_OVERVIEW = `# The Full Computing Supply Chain

The modern computing supply chain spans from geological extraction to air-conditioned server halls — a chain so specialized and geographically concentrated that a single factory or supplier disruption can halt global chip production for months.

---

## 1. Raw Materials

**Silicon** (from **quartz sand**) is refined to **metallurgical-grade silicon**, then further purified via the **Siemens process** to **polysilicon** (99.9999999% pure — "nine nines"). **Wacker Chemie** (Germany) and **OCI** (South Korea) dominate polysilicon supply.

**Rare earth elements** (**neodymium**, **dysprosium**, **terbium**) go into motors, magnets, and phosphors. **China** controls ~85% of rare earth refining — a critical **geopolitical chokepoint**.

**Specialty gases** are essential and overlooked:
- **Neon** (used in excimer lasers for lithography) — ~70% historically from Ukraine (**Ingas**, **Cryoin**)
- **Fluorine**, **Arsine**, **Phosphine** — dopant and etch gases
- **Helium** — cooling and purging

Key chokepoint: specialty gas supply is geographically concentrated with very few qualified suppliers.

---

## 2. Wafer Production

Polysilicon is melted and grown into a **boule** via the **Czochralski process**, then sliced into **300mm wafers** (the leading-edge standard). **Shin-Etsu Chemical** and **Sumco** (both Japan) supply ~60% of global silicon wafers. Wafer surface must be polished to **angstrom-level flatness** — any defect propagates to every chip on that wafer.

**SiC (Silicon Carbide)** wafers are the emerging substrate for power electronics in EVs and data centers. **Wolfspeed** (US) and **Coherent** lead here.

---

## 3. Semiconductor Fabrication

The fab is where silicon becomes logic. **TSMC** (Taiwan) accounts for ~92% of the world's most advanced chips (below 7nm). **Samsung Foundry** and **Intel Foundry** are the only other credible players at the leading edge.

Key processes:
- **Photolithography** — patterning circuits using light. **Extreme Ultraviolet (EUV)** lithography uses 13.5nm wavelength light; only **ASML** (Netherlands) manufactures EUV machines (~$370M each, ~$400M+ for High-NA EUV). Every sub-5nm fab depends entirely on ASML.
- **Deposition** — adding thin films via **CVD** (Chemical Vapor Deposition) and **ALD** (Atomic Layer Deposition). **Applied Materials** and **Lam Research** dominate.
- **Etching** — removing material to define features. **Lam Research** and **Tokyo Electron** lead.
- **CMP (Chemical Mechanical Planarization)** — polishing layers flat between steps. **Applied Materials**, **Ebara**.
- **Doping** — implanting ions (boron, phosphorus, arsenic) to create p/n junctions. **Axcelis Technologies** dominates ion implant tools.
- **Process nodes** — **3nm**, **2nm**, **5nm** refer to transistor density, not physical gate length. Each node requires new tooling, new materials, and years of process development.

**CHIPS Act** and **EU Chips Act** are attempting to reshore advanced fab capacity — but a new leading-edge fab takes 5–7 years and $20–30B to build.

---

## 4. Advanced Packaging

Raw dies must be packaged for use. Post **Moore's Law** slowdown, advanced packaging is where many performance gains now come from.

- **CoWoS (Chip-on-Wafer-on-Substrate)** — TSMC's interposer-based packaging that connects **HBM memory** stacks directly to the GPU die on a silicon interposer. Critical for **H100**, **H200**, and **Blackwell** (B100/B200). CoWoS capacity was the key bottleneck for Nvidia in 2023–2024.
- **HBM (High Bandwidth Memory)** — 3D-stacked DRAM with **TSVs (Through-Silicon Vias)**, delivering 1–4 TB/s bandwidth vs ~100 GB/s for GDDR. **SK Hynix** leads (HBM3E); **Samsung** and **Micron** are behind. HBM yield is notoriously difficult.
- **FOVEROS** (Intel) — 3D face-to-face die stacking
- **SoIC (System on Integrated Chips)** — TSMC's 3D stacking for logic-on-logic
- **Substrates** — **Ibiden** and **Shinko** (Japan) dominate **ABF (Ajinomoto Build-up Film)** substrates used in high-end processors. ABF substrate shortage constrained PC CPU supply in 2021.

---

## 5. GPU Architecture

The GPU is the workhorse of AI compute. **Nvidia** dominates AI training (80–95% market share) via hardware + **CUDA** software lock-in built over 15 years.

Key components:
- **Streaming Multiprocessors (SMs)** — thousands of parallel CUDA cores for SIMD workloads
- **Tensor Cores** — matrix math accelerators optimized for INT8, FP16, FP8 — essential for transformer training and inference
- **NVLink** — high-bandwidth GPU-to-GPU interconnect. H100: 900 GB/s; Blackwell NVLink 5.0: 1.8 TB/s
- **HBM stack** — H100 SXM has 80GB HBM3, 3.35 TB/s bandwidth
- **Transformer Engine** — dynamic mixed-precision (FP8/FP16) scaling for LLM workloads
- **NVSwitch** — fabric chip enabling all-to-all GPU communication within a node

**AMD** (MI300X with 192GB HBM) and **Google** (**TPU v5p**) are credible alternatives. **Cerebras** (wafer-scale), **Groq** (LPU), and **Tenstorrent** offer niche architectures.

---

## 6. Memory Subsystems

- **HBM3E** — AI accelerator memory (SK Hynix, Samsung, Micron)
- **GDDR7** — consumer GPU memory. **Samsung**, **SK Hynix**, **Micron**
- **LPDDR5X** — mobile and edge AI memory
- **DDR5** — server DRAM. Supply dominated by Samsung, SK Hynix, Micron (an oligopoly)
- **NAND Flash** — storage tier. **Samsung**, **SK Hynix**, **Micron**, **Kioxia**, **Western Digital**
- **CXL (Compute Express Link)** — emerging protocol for memory pooling and expansion across PCIe 5.0+

---

## 7. PCBs and Server Nodes

GPUs land on **server boards** manufactured by **ODMs**: **Supermicro**, **Quanta**, **Wistron**, **Foxconn**. Key board components: **VRMs** (voltage regulators), **PCIe Gen5 switches** (**Broadcom**, **Microchip**), **NVMe SSDs**, **BMCs** (baseboard management controllers, dominated by **ASPEED**).

Nvidia's **NVL72** (GB200 rack-scale unit) integrates 72 Blackwell GPUs into a single liquid-cooled chassis — blurring the line between server and rack. Requires 120kW of power per rack.

**Custom silicon** (**CSPs**): **Google TPU**, **AWS Trainium/Inferentia**, **Microsoft Maia**, **Meta MTIA** — hyperscalers building in-house silicon to reduce Nvidia dependency.

---

## 8. Datacenter Infrastructure

A modern AI datacenter requires:

**Power**: 100–500 MW per campus (a small city's worth). **Power Purchase Agreements (PPAs)** with renewable sources. **Backup diesel generators** are standard; **hydrogen fuel cells** and **nuclear SMRs** are being explored. Power delivery at scale is now a primary site selection constraint.

**Cooling**: **Direct Liquid Cooling (DLC)** pipes coolant directly to chips — mandatory for >400W TDP cards. **Rear-door heat exchangers** and **immersion cooling** (single/two-phase) for extreme densities. **Cooling Distribution Units (CDUs)** from **Vertiv** and **Schneider Electric**.

**Networking**: **InfiniBand NDR** (**Mellanox/Nvidia**) at 400Gb/s for GPU clusters — dominates HPC/AI. **Ethernet** (**Arista**, **Broadcom** Tomahawk/Jericho ASICs) for scale-out. **Spine-leaf topology** with **RDMA over Converged Ethernet (RoCE)** for low-latency. **Optical transceivers** (**Coherent**, **II-VI**, **Fabrinet**) are a quiet bottleneck.

**Operators**: Hyperscalers (**Microsoft Azure**, **AWS**, **Google Cloud**, **Meta**) build their own campuses. Pure-play AI cloud: **CoreWeave**, **Lambda Labs**, **Crusoe Energy**. Co-location providers: **Equinix**, **Digital Realty**.

---

## Go Deeper
- Why does TSMC's geographic concentration in Taiwan create a systemic risk, and what are the US, Japan, and EU efforts to diversify?
- How does HBM supply constrain AI accelerator production, and why can't SK Hynix simply build more capacity overnight?
- What is ASML's moat in EUV lithography, and why has no other company been able to replicate it in 30+ years?`
