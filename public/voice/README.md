# เสียงผู้ชายไทยที่ทำงานในเครื่อง

ไฟล์ถูกเปลี่ยนชื่อจากต้นฉบับ และ english.json ถูกย่อจากพจนานุกรมเดิม

| ไฟล์ | ที่มา | สัญญา |
|---|---|---|
| model.onnx, male.bin, vocab.json | [Capy Nano TTS v0.2.4](https://github.com/redeian/capy-nano-tts) โดย Chatchai Wangwiwattana / Mark Digital Academy | Apache-2.0 |
| thai.json, src/voice/g2p.js, normalizer.js, tokenizer.js | [MakHamTTS](https://github.com/wannaphong/MakHamTTS), [FastThaiG2P](https://github.com/awslabs/FastThaiG2P) | Apache-2.0 |
| names.bin, src/voice/names.js | TLTK, จุฬาลงกรณ์มหาวิทยาลัย | BSD-3-Clause |
| english.json | [misaki](https://github.com/hexgrad/misaki), [misaki-js](https://github.com/CrealikaCom/misaki-js) | Apache-2.0 |
| ort.mjs, ort.wasm (คัดลอกตอน build) | ONNX Runtime Web, Microsoft | MIT |

ข้อมูลที่ผู้สร้างใช้ฝึกเสียง: MakHamTTS-dataset (CC-BY-4.0) และ MaFaiTTS-v1-dataset (CC-BY-SA-4.0) โดย PyThaiNLP
